-- An explicit scheduled-confirmation entry point for the existing hybrid RPC.
-- Legacy clients and Archive continue to use the existing transaction writer.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';

create function public.apply_movo_scheduled_log_operation(
  p_operation_id uuid, p_group text, p_kind text, p_record_id uuid,
  p_payload jsonb, p_expected_updated_at timestamptz, p_revision bigint default 0
) returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_schedule public.scheduled_transactions;
  v_ack jsonb;
  v_accounts integer;
  v_replay boolean;
  v_next date;
  v_recurring boolean;
begin
  if v_user is null then
    raise exception 'sign_in_required' using errcode = '42501';
  end if;
  if p_group is distinct from 'transactions' or p_kind is distinct from 'create'
     or p_payload->>'schedule_id' is null
     or coalesce(p_payload->>'external_reference', '') not like 'movo-schedule:%'
     or coalesce(p_payload->'is_pending', 'false'::jsonb) <> 'false'::jsonb then
    raise exception 'invalid_scheduled_log_operation' using errcode = '22023';
  end if;

  -- Inspect replay state under the canonical writer's operation lock. An
  -- old acknowledgement can never advance a schedule that was edited later.
  perform pg_advisory_xact_lock(hashtextextended(v_user::text || ':' || p_operation_id::text, 0));
  select exists (select 1 from public.movo_sync_operations o
                 where o.user_id = v_user and o.operation_id = p_operation_id) into v_replay;

  -- The existing writer verifies ownership, plan and idempotency. Its insert
  -- guard locks the schedule and checks the current occurrence before posting.
  v_ack := public.apply_movo_sync_operation(p_operation_id, p_group, p_kind,
    p_record_id, p_payload, p_expected_updated_at, p_revision);
  if v_replay then return v_ack; end if;

  select s.* into v_schedule
    from public.scheduled_transactions s
   where s.user_id = v_user and s.id = (p_payload->>'schedule_id')::uuid
     and s.status = 'scheduled'
     and p_payload->>'external_reference' = 'movo-schedule:' || s.id::text || ':' || s.scheduled_for::text
     and exists (select 1 from public.transactions t
                  where t.id = p_record_id and t.user_id = v_user
                    and t.schedule_id = s.id and t.external_reference = p_payload->>'external_reference')
   for update;
  if not found then
    raise exception 'scheduled_log_advance_conflict' using errcode = '55000';
  end if;

  if v_ack->'record'->>'transaction_type' is distinct from v_schedule.transaction_type
     or v_ack->'record'->>'currency' is distinct from v_schedule.currency then
    raise exception 'scheduled_log_type_or_currency_mismatch' using errcode = '22023';
  end if;

  perform 1 from public.financial_accounts a
   where a.user_id = v_user and a.currency = v_schedule.currency
     and not a.is_archived and a.account_type in ('bank', 'e_wallet', 'cash')
     and a.id in ((v_ack->'record'->>'account_id')::uuid, (v_ack->'record'->>'transfer_to_account_id')::uuid)
   order by a.id for share;
  get diagnostics v_accounts = row_count;
  if v_accounts <> (case when v_schedule.transaction_type = 'transfer' then 2 else 1 end) then
    raise exception 'scheduled_log_account_ineligible' using errcode = '22023';
  end if;

  v_next := case v_schedule.frequency
    when 'weekly' then v_schedule.scheduled_for + 7
    when 'monthly' then (v_schedule.scheduled_for + interval '1 month')::date
    when 'yearly' then (v_schedule.scheduled_for + interval '1 year')::date
    else v_schedule.scheduled_for
  end;
  v_recurring := v_schedule.frequency <> 'once'
    and (v_schedule.ends_on is null or v_next <= v_schedule.ends_on);

  update public.scheduled_transactions
     set scheduled_for = case when v_recurring then v_next else v_schedule.scheduled_for end,
         status = case when v_recurring then 'scheduled' else 'completed' end,
         last_logged_at = (v_ack->'record'->>'occurred_at')::timestamptz,
         last_transaction_id = p_record_id,
         snoozed_until = null,
         updated_at = clock_timestamp()
   where id = v_schedule.id and user_id = v_user;

  return v_ack;
end
$$;

revoke all on function public.apply_movo_scheduled_log_operation(uuid, text, text, uuid, jsonb, timestamptz, bigint)
  from public, anon, authenticated, service_role;
grant execute on function public.apply_movo_scheduled_log_operation(uuid, text, text, uuid, jsonb, timestamptz, bigint)
  to authenticated;

commit;
