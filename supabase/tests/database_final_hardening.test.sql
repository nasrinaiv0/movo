-- Run only on disposable PostgreSQL. Existing focused suites cover the
-- financial mutations, hybrid sync, friend import and atomic loan behavior.
begin;
do $audit$
declare expected text[] := array['allocate_goal_funds','allocate_plan_funds','apply_movo_sync_operation','claim_movo_trial','create_loan_atomic','delete_transaction_with_reversals','ensure_bill_occurrences','movo_account_erasure_pending','movo_import_friend_transaction','movo_plan_status','record_bill_payment','record_loan_event','record_receivable_event','release_goal_allocation','release_plan_funding_allocation','restore_transaction_links','reverse_allocation_event','update_bill_occurrence']; actual text[];
begin
 select array_agg(p.proname::text order by p.proname) into actual from pg_proc p
 where p.pronamespace='public'::regnamespace and p.prosecdef and has_function_privilege('authenticated',p.oid,'EXECUTE');
 if actual is distinct from expected then raise exception 'privileged RPC inventory drift: %',actual; end if;
 if exists(select 1 from pg_proc p where p.pronamespace='public'::regnamespace and p.proname=any(expected)
   and p.prosecdef and (has_function_privilege('anon',p.oid,'EXECUTE') or not exists(select 1 from unnest(p.proconfig) v where v like 'search_path=%')))
 then raise exception 'privileged RPC grant or search_path regression'; end if;
 if exists(select 1 from pg_class c where c.relnamespace='public'::regnamespace and c.relkind in ('r','p') and not c.relrowsecurity)
 then raise exception 'public table lacks RLS'; end if;
 if (select count(*) from pg_constraint where convalidated and conname in
   ('transactions_schedule_owner_fk','scheduled_transactions_last_transaction_owner_fk','transactions_safe_cents')
   and conrelid in ('public.transactions'::regclass,'public.scheduled_transactions'::regclass))<>3 then
   raise exception 'constraint validation missing'; end if;
 if exists(select 1 from pg_proc p where p.pronamespace='public'::regnamespace
   and p.proname in ('log_automation_transaction_v2','log_automation_transfer')
   and not coalesce(p.proconfig @> array['search_path=pg_catalog, pg_temp'],false)) then raise exception 'automation search path drift'; end if;
 if not has_column_privilege('service_role','auth.users','last_sign_in_at','select')
 then raise exception 'owner Auth column grant missing'; end if;
 if not exists(select 1 from pg_policies where schemaname='storage' and tablename='objects' and policyname='premium_stickers_paid_read' and permissive='RESTRICTIVE')
 or not exists(select 1 from pg_policies where schemaname='storage' and tablename='objects' and policyname='premium_stickers_no_anonymous' and permissive='RESTRICTIVE')
 then raise exception 'premium sticker restrictive policy missing'; end if;
end $audit$;

insert into auth.users(id,email_confirmed_at,created_at) values
 ('00000000-0000-4000-8000-000000009811',now(),now()),
 ('00000000-0000-4000-8000-000000009812',now(),now());
select set_config('request.jwt.claims','{"role":"authenticated"}',true);
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000009811',true);
set local role authenticated;
do $$ declare first jsonb; again jsonb; begin
 begin
  perform public.movo_plan_status('00000000-0000-4000-8000-000000009812');
  raise exception 'foreign plan status leaked';
 exception when insufficient_privilege then null; end;
 if public.movo_account_erasure_pending() then raise exception 'fresh user unexpectedly frozen'; end if;
 first:=public.claim_movo_trial();
 again:=public.claim_movo_trial();
 if first->>'tier' is distinct from 'pro' or first->>'expiresAt' is distinct from again->>'expiresAt' then
   raise exception 'verified owner trial or replay failed';
 end if;
end $$;
reset role;
insert into public.movo_account_erasure_requests(user_id) values ('00000000-0000-4000-8000-000000009812');
set local role authenticated;
do $$ begin
 if public.movo_account_erasure_pending() then raise exception 'another tenant erasure leaked into own status'; end if;
 perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000009812',true);
 if not public.movo_account_erasure_pending() then raise exception 'owner erasure not detected'; end if;
end $$;
reset role;
rollback;
