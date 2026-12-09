-- Synthetic owners and records in the disposable finance migration harness.
begin;
set local request.jwt.claims = '{"role":"service_role"}';
insert into auth.users(id) values
 ('00000000-0000-0000-0000-00000000e101'), ('00000000-0000-0000-0000-00000000e102');
insert into public.movo_manual_plan_grants(user_id,tier,expires_at,reason) values
 ('00000000-0000-0000-0000-00000000e101','pro_plus',now()+interval '1 day','isolated scheduled transfer'),
 ('00000000-0000-0000-0000-00000000e102','pro',now()+interval '1 day','isolated plan rollback');
insert into public.financial_accounts(id,user_id,name,account_type,currency) values
 ('10000000-0000-0000-0000-00000000e101','00000000-0000-0000-0000-00000000e101','Source','bank','PHP'),
 ('10000000-0000-0000-0000-00000000e102','00000000-0000-0000-0000-00000000e101','Destination','bank','PHP'),
 ('10000000-0000-0000-0000-00000000e103','00000000-0000-0000-0000-00000000e102','Other Bank','bank','PHP'),
 ('10000000-0000-0000-0000-00000000e104','00000000-0000-0000-0000-00000000e101','Foreign Currency','bank','USD');
insert into public.scheduled_transactions
 (id,user_id,title,transaction_type,amount,account_id,transfer_to_account_id,scheduled_for,frequency,ends_on,snoozed_until)
 values
 ('40000000-0000-0000-0000-00000000e101','00000000-0000-0000-0000-00000000e101','Monthly transfer','transfer',21,
  '10000000-0000-0000-0000-00000000e101','10000000-0000-0000-0000-00000000e102','2027-01-31','monthly','2027-02-28',now()),
 ('40000000-0000-0000-0000-00000000e102','00000000-0000-0000-0000-00000000e102','After downgrade','expense',21,
  '10000000-0000-0000-0000-00000000e103',null,'2027-01-31','once',null,null),
 ('40000000-0000-0000-0000-00000000e103','00000000-0000-0000-0000-00000000e101','Old client','expense',21,
  '10000000-0000-0000-0000-00000000e101',null,'2027-01-31','once',null,null);

create function pg_temp.scheduled_payload(p_schedule uuid, p_account uuid, p_occurrence date, p_destination uuid default null)
returns jsonb language sql as $$
 select jsonb_build_object('schedule_id',p_schedule,'account_id',p_account,'transfer_to_account_id',p_destination,
   'transaction_type',case when p_destination is null then 'expense' else 'transfer' end,
   'currency','PHP','merchant','Scheduled entry','amount',21,
   'occurred_at',case when p_occurrence='2027-01-31' then '2027-02-02T07:08:09Z' else '2027-03-02T07:08:09Z' end,
   'external_reference','movo-schedule:' || p_schedule::text || ':' || p_occurrence::text)
$$;

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-00000000e101';
set local request.jwt.claims = '{"role":"authenticated","sub":"00000000-0000-0000-0000-00000000e101"}';
do $$
declare
  v_schedule uuid := '40000000-0000-0000-0000-00000000e101';
  legacy_schedule uuid := '40000000-0000-0000-0000-00000000e103';
  source_id uuid := '10000000-0000-0000-0000-00000000e101';
  target_id uuid := '10000000-0000-0000-0000-00000000e102';
  operation_id uuid := gen_random_uuid();
  entry_id uuid := gen_random_uuid();
  input jsonb := pg_temp.scheduled_payload(v_schedule,source_id,'2027-01-31',target_id);
  ack jsonb;
begin
  begin
    perform public.apply_movo_scheduled_log_operation(gen_random_uuid(),'transactions','create',gen_random_uuid(),
      pg_temp.scheduled_payload(v_schedule,source_id,'2027-01-31','10000000-0000-0000-0000-00000000e103'),null,0);
    raise exception 'cross-owner transfer destination was accepted';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.apply_movo_scheduled_log_operation(gen_random_uuid(),'transactions','create',gen_random_uuid(),
      pg_temp.scheduled_payload(v_schedule,source_id,'2027-01-31','10000000-0000-0000-0000-00000000e104'),null,0);
    raise exception 'mixed-currency transfer was accepted';
  exception when invalid_parameter_value then
    if sqlerrm <> 'scheduled_log_account_ineligible' then raise; end if;
  end;

  ack := public.apply_movo_scheduled_log_operation(operation_id,'transactions','create',entry_id,input,null,0);
  if not exists(select 1 from public.scheduled_transactions where id=v_schedule and status='scheduled'
    and scheduled_for='2027-02-28' and last_transaction_id=entry_id and snoozed_until is null
    and last_logged_at='2027-02-02T07:08:09Z') then
    raise exception 'monthly schedule did not advance atomically from the due date';
  end if;
  if not exists(select 1 from public.transactions t where t.id=entry_id and t.transaction_type='transfer'
    and t.account_id=source_id and t.transfer_to_account_id=target_id) then
    raise exception 'transfer accounts were not preserved';
  end if;
  if public.apply_movo_scheduled_log_operation(operation_id,'transactions','create',entry_id,input,null,0) is distinct from ack
     or (select count(*) from public.transactions t where t.schedule_id=v_schedule) <> 1 then
    raise exception 'same operation did not replay its original acknowledgement';
  end if;
  begin
    perform public.apply_movo_scheduled_log_operation(gen_random_uuid(),'transactions','create',gen_random_uuid(),
      pg_temp.scheduled_payload(v_schedule,target_id,'2027-01-31',source_id),null,0);
    raise exception 'changed accounts allowed duplicate occurrence';
  exception when unique_violation then null;
  end;

  perform public.apply_movo_scheduled_log_operation(gen_random_uuid(),'transactions','create',gen_random_uuid(),
    pg_temp.scheduled_payload(v_schedule,source_id,'2027-02-28',target_id),null,0);
  if not exists(select 1 from public.scheduled_transactions where id=v_schedule and status='completed' and scheduled_for='2027-02-28') then
    raise exception 'the last occurrence did not complete the schedule';
  end if;
  update public.scheduled_transactions set status='scheduled', scheduled_for='2027-01-31' where id=v_schedule;
  if public.apply_movo_scheduled_log_operation(operation_id,'transactions','create',entry_id,input,null,0) is distinct from ack
     or not exists(select 1 from public.scheduled_transactions where id=v_schedule and scheduled_for='2027-01-31') then
    raise exception 'replay overwrote a later schedule edit';
  end if;

  perform public.apply_movo_sync_operation(gen_random_uuid(),'transactions','create',gen_random_uuid(),
    pg_temp.scheduled_payload(legacy_schedule,source_id,'2027-01-31'),null,0);
  if not exists(select 1 from public.scheduled_transactions where id=legacy_schedule and status='scheduled' and last_transaction_id is null) then
    raise exception 'legacy caller lost its expected separate advance';
  end if;
end $$;

set local request.jwt.claim.sub = '00000000-0000-0000-0000-00000000e102';
set local request.jwt.claims = '{"role":"authenticated","sub":"00000000-0000-0000-0000-00000000e102"}';
do $$
declare
  v_schedule uuid := '40000000-0000-0000-0000-00000000e102';
  v_account uuid := '10000000-0000-0000-0000-00000000e103';
  v_entry uuid := gen_random_uuid();
  v_operation uuid := gen_random_uuid();
begin
  begin
    perform public.apply_movo_scheduled_log_operation(v_operation,'transactions','create',v_entry,
      pg_temp.scheduled_payload(v_schedule,v_account,'2027-01-31'),null,0);
    raise exception 'schedule advance should fail for a Pro-only user';
  exception when insufficient_privilege then
    if sqlerrm <> 'pro_plus_required' then raise; end if;
  end;
  if exists(select 1 from public.transactions where id=v_entry)
     or exists(select 1 from public.movo_sync_operations where operation_id=v_operation)
     or not exists(select 1 from public.scheduled_transactions where id=v_schedule and status='scheduled' and last_transaction_id is null) then
    raise exception 'a failed schedule advance left a ledger row, acknowledgement or changed schedule';
  end if;

  begin
    perform public.apply_movo_scheduled_log_operation(gen_random_uuid(),'transactions','create',gen_random_uuid(),
      pg_temp.scheduled_payload('40000000-0000-0000-0000-00000000e101',v_account,'2027-02-28'),null,0);
    raise exception 'cross-owner schedule was accepted';
  exception when insufficient_privilege then null;
  end;
end $$;

reset role;
do $$ begin
  if has_function_privilege('anon','public.apply_movo_scheduled_log_operation(uuid,text,text,uuid,jsonb,timestamptz,bigint)','EXECUTE')
     or has_function_privilege('service_role','public.apply_movo_scheduled_log_operation(uuid,text,text,uuid,jsonb,timestamptz,bigint)','EXECUTE') then
    raise exception 'scheduled confirmation RPC must be for authenticated owners';
  end if;
end $$;
rollback;
