-- Scheduled-log guard: one log per occurrence (across accounts), active schedules only, current occurrence only.
-- Synthetic fixtures in the disposable database; everything rolls back.
begin;
select set_config('request.jwt.claims','{"role":"service_role"}',true);
insert into auth.users(id) values ('00000000-0000-0000-0000-00000000e001'), ('00000000-0000-0000-0000-00000000e002');
insert into public.movo_manual_plan_grants(user_id,tier,expires_at,reason)
 select id,'pro',now()+interval '1 day','isolated scheduled-log guard test' from auth.users
 where id in ('00000000-0000-0000-0000-00000000e001','00000000-0000-0000-0000-00000000e002');
insert into public.financial_accounts(id,user_id,name,account_type,opening_balance) values
 ('10000000-0000-0000-0000-00000000e001','00000000-0000-0000-0000-00000000e001','Bank A','bank',1000),
 ('10000000-0000-0000-0000-00000000e002','00000000-0000-0000-0000-00000000e001','Bank B','bank',1000),
 ('10000000-0000-0000-0000-00000000e003','00000000-0000-0000-0000-00000000e002','Other bank','bank',1000);
insert into public.scheduled_transactions(id,user_id,title,transaction_type,amount,account_id,scheduled_for,frequency,status) values
 ('40000000-0000-0000-0000-00000000e001','00000000-0000-0000-0000-00000000e001','Rent','expense',100,'10000000-0000-0000-0000-00000000e001','2026-12-01','monthly','scheduled'),
 ('40000000-0000-0000-0000-00000000e002','00000000-0000-0000-0000-00000000e001','Gym','expense',20,'10000000-0000-0000-0000-00000000e001','2026-12-01','monthly','cancelled');

create function pg_temp.log(p_id uuid, p_schedule uuid, p_account uuid, p_reference text, p_user uuid default '00000000-0000-0000-0000-00000000e001')
returns void language sql as $$
 insert into public.transactions(id,user_id,account_id,transaction_type,amount,merchant,occurred_at,external_reference,schedule_id)
 values (p_id,p_user,p_account,'expense',100,'Rent',clock_timestamp(),p_reference,p_schedule) $$;
create function pg_temp.expect_error(p_sql text, p_state text) returns void language plpgsql as $$
begin
  begin execute p_sql; exception when others then
    if sqlstate <> p_state then raise exception 'expected % but got %: % (%)', p_state, sqlstate, sqlerrm, p_sql; end if;
    return;
  end;
  raise exception 'expected % but statement succeeded: %', p_state, p_sql;
end $$;

-- First log of the current occurrence posts.
select pg_temp.log('20000000-0000-0000-0000-00000000e001','40000000-0000-0000-0000-00000000e001','10000000-0000-0000-0000-00000000e001','movo-schedule:40000000-0000-0000-0000-00000000e001:2026-12-01');
-- #1: a second device logging the same occurrence to a DIFFERENT account is a duplicate.
select pg_temp.expect_error($q$select pg_temp.log('20000000-0000-0000-0000-00000000e002','40000000-0000-0000-0000-00000000e001','10000000-0000-0000-0000-00000000e002','movo-schedule:40000000-0000-0000-0000-00000000e001:2026-12-01')$q$, '23505');
-- #2: a cancelled schedule cannot be logged.
select pg_temp.expect_error($q$select pg_temp.log('20000000-0000-0000-0000-00000000e003','40000000-0000-0000-0000-00000000e002','10000000-0000-0000-0000-00000000e001','movo-schedule:40000000-0000-0000-0000-00000000e002:2026-12-01')$q$, '55000');
-- #3: once the schedule moved on, an old occurrence cannot be logged (stale replay).
update public.scheduled_transactions set scheduled_for='2027-01-01' where id='40000000-0000-0000-0000-00000000e001';
select pg_temp.expect_error($q$select pg_temp.log('20000000-0000-0000-0000-00000000e004','40000000-0000-0000-0000-00000000e001','10000000-0000-0000-0000-00000000e001','movo-schedule:40000000-0000-0000-0000-00000000e001:2026-11-01')$q$, '55000');
-- The next occurrence posts normally.
select pg_temp.log('20000000-0000-0000-0000-00000000e005','40000000-0000-0000-0000-00000000e001','10000000-0000-0000-0000-00000000e002','movo-schedule:40000000-0000-0000-0000-00000000e001:2027-01-01');
-- Another owner cannot log against this schedule.
select pg_temp.expect_error($q$select pg_temp.log('20000000-0000-0000-0000-00000000e006','40000000-0000-0000-0000-00000000e001','10000000-0000-0000-0000-00000000e003','movo-schedule:40000000-0000-0000-0000-00000000e001:2027-01-01','00000000-0000-0000-0000-00000000e002')$q$, '23503');
-- Ordinary transactions and other references are untouched.
insert into public.transactions(id,user_id,account_id,transaction_type,amount,merchant,occurred_at,external_reference)
 values ('20000000-0000-0000-0000-00000000e007','00000000-0000-0000-0000-00000000e001','10000000-0000-0000-0000-00000000e001','expense',5,'Coffee',now(),'manual-1');
do $$ begin
  if (select count(*) from public.transactions where schedule_id='40000000-0000-0000-0000-00000000e001') <> 2 then
    raise exception 'scheduled log guard: expected exactly two logs'; end if;
  if has_function_privilege('authenticated','public.movo_guard_scheduled_log()','EXECUTE')
     or has_function_privilege('anon','public.movo_guard_scheduled_log()','EXECUTE') then
    raise exception 'scheduled log guard function must not be callable by clients'; end if;
end $$;
rollback;
