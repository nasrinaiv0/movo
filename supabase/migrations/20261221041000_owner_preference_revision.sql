-- Compare-and-swap of an owner's settings must not depend on either device's
-- clock. Do not backfill, replace a user's row, change RLS, or grant new access.
begin;
create function movo_session_guard.preference_revision() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := clock_timestamp();
  if tg_op = 'UPDATE' and isfinite(old.updated_at) and old.updated_at >= new.updated_at then
    new.updated_at := old.updated_at + interval '1 microsecond';
  end if;
  return new;
end $$;
revoke all on function movo_session_guard.preference_revision() from public, anon, authenticated, service_role;
create trigger movo_preference_revision before insert or update on public.user_preferences
  for each row execute function movo_session_guard.preference_revision();
commit;
