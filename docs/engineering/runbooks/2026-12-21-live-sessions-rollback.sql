-- Rollback for the live-session migrations applied to production on 2026-12-21 (PR #512).
-- Run the first two statements alone in an emergency; they stop the request-time session check.
-- Emergency: this first statement alone stops the session check on every API request.
alter role authenticator in database postgres reset pgrst.db_pre_request;
notify pgrst, 'reload config';

-- Full rollback of 20261221041000 and 20261220220000 (in that order).
begin;
drop trigger if exists movo_preference_revision on public.user_preferences;
do $$
declare t record;
begin
  for t in select schemaname, tablename from pg_policies where policyname = 'movo_session_required' loop
    execute format('drop policy movo_session_required on %I.%I', t.schemaname, t.tablename);
  end loop;
  for t in select c.relname from pg_trigger g join pg_class c on c.oid = g.tgrelid
           join pg_namespace n on n.oid = c.relnamespace
           where g.tgname = 'movo_change' and n.nspname = 'public' loop
    execute format('drop trigger movo_change on public.%I', t.relname);
  end loop;
  if exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime'
             and schemaname = 'public' and tablename = 'movo_workspace_changes') then
    alter publication supabase_realtime drop table public.movo_workspace_changes;
  end if;
end $$;
drop trigger if exists movo_linked_session on public.movo_automation_events;
drop trigger if exists movo_linked_session on public.movo_automation_inbox;
drop function if exists public.movo_device_sessions(), public.movo_revoke_device(text),
  public.movo_sync_pulse(), public.movo_confirm_deletions(text, uuid[]),
  public.movo_automation_session_active(text), public.movo_check_session();
drop table if exists public.movo_workspace_changes;
-- Only the new link metadata; no financial or token rows are removed.
alter table public.movo_automation_tokens drop column if exists session_handle;
drop schema if exists movo_session_guard cascade;
delete from supabase_migrations.schema_migrations where name in ('20261220220000_live_sessions_and_sync', '20261221041000_owner_preference_revision');
notify pgrst, 'reload schema';
notify pgrst, 'reload config';
commit;
