-- Scheduled-payment logs (external_reference 'movo-schedule:<schedule>:<occurrence>') post at most once per
-- occurrence, only while the schedule is active, and only for the occurrence the schedule is currently on.
--
-- Why a trigger and not a new RPC: every ledger insert already goes through the existing SECURITY DEFINER paths
-- (hybrid sync, legacy inserts), including queued offline writes and older app versions. A BEFORE INSERT guard
-- covers all of them without changing the sync contract. A rejected direct write carries an SQL error code, so
-- the device rolls its local copy back (hybridFinanceWriter); a duplicate (23505) makes the app reuse the
-- existing log. Other transactions, including any with schedule_id but another reference, are untouched.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';

create or replace function public.movo_guard_scheduled_log()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_status text;
  v_occurrence date;
begin
  if new.schedule_id is null or new.external_reference is null
     or new.external_reference not like 'movo-schedule:%' then
    return new;
  end if;
  -- The row lock serialises concurrent logs of the same schedule (two devices, any accounts), so the
  -- duplicate check below sees a log committed by the other writer.
  select s.status, s.scheduled_for into v_status, v_occurrence
    from public.scheduled_transactions s
   where s.id = new.schedule_id and s.user_id = new.user_id
   for update;
  if not found then
    raise exception 'schedule_not_found' using errcode = '23503';
  end if;
  if exists (select 1 from public.transactions t
              where t.user_id = new.user_id and t.schedule_id = new.schedule_id
                and t.external_reference = new.external_reference) then
    raise exception 'schedule_occurrence_already_logged' using errcode = '23505';
  end if;
  if v_status <> 'scheduled' then
    raise exception 'schedule_not_active' using errcode = '55000';
  end if;
  if new.external_reference <> 'movo-schedule:' || new.schedule_id::text || ':' || v_occurrence::text then
    raise exception 'schedule_occurrence_stale' using errcode = '55000';
  end if;
  return new;
end
$$;

revoke all on function public.movo_guard_scheduled_log() from public, anon, authenticated;

drop trigger if exists movo_guard_scheduled_log on public.transactions;
create trigger movo_guard_scheduled_log
  before insert on public.transactions
  for each row execute function public.movo_guard_scheduled_log();

commit;
