-- Staged upgrade. MOVO uses Supabase Auth with a session_id on every user JWT.
-- No changes to provider schema, existing financial data, prices or entitlements.
begin;
set local lock_timeout = '5s';

-- A targeted logout must also invalidate every refresh token for that session.
-- Refuse unsupported Auth schemas rather than claiming to have signed anyone out.
do $$
begin
  if not has_table_privilege(current_user,'auth.sessions','SELECT') or
     not has_table_privilege(current_user,'auth.sessions','DELETE') or
     not exists (
       select 1 from pg_constraint fk
       join pg_attribute a on a.attrelid=fk.conrelid and a.attnum=fk.conkey[1]
       join pg_attribute b on b.attrelid=fk.confrelid and b.attnum=fk.confkey[1]
       where fk.conrelid='auth.refresh_tokens'::regclass and fk.contype='f'
         and fk.confrelid='auth.sessions'::regclass and fk.confdeltype='c'
         and array_length(fk.conkey,1)=1 and a.attname='session_id' and b.attname='id'
         and fk.convalidated
     ) then
    raise exception 'Session release requires provider session access and refresh-token cascade';
  end if;
end $$;

create schema movo_session_guard;
revoke all on schema movo_session_guard from public,anon,authenticated,service_role;

create function movo_session_guard.live() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from auth.sessions s
    where s.user_id=auth.uid() and s.id::text=auth.jwt()->>'session_id'
      and (s.not_after is null or s.not_after>statement_timestamp())
  )
$$;
revoke all on function movo_session_guard.live() from public,anon,authenticated,service_role;
grant execute on function movo_session_guard.live() to authenticated;

-- PostgREST calls this before *all* user requests, including security-definer
-- RPCs which may otherwise bypass table policies. Never replace another hook.
create function public.movo_check_session() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if (current_setting('role',true)='authenticated' or auth.jwt()->>'role'='authenticated' or auth.uid() is not null)
    and not movo_session_guard.live() then
    raise sqlstate 'PT401' using message='movo_session_revoked';
  end if;
end $$;
revoke all on function public.movo_check_session() from public;
grant execute on function public.movo_check_session() to anon,authenticated,service_role;

do $$
declare db_oid oid := (select oid from pg_database where datname=current_database());
begin
  if exists(
    select 1 from pg_db_role_setting s, unnest(s.setconfig) setting
    where s.setrole in (0,'authenticator'::regrole::oid) and s.setdatabase in (0,db_oid)
      and split_part(setting,'=',1)='pgrst.db_pre_request'
      and split_part(setting,'=',2) not in ('','public.movo_check_session')
  ) then raise exception 'An existing PostgREST request hook must be composed with movo_check_session first';
  end if;
  execute format('alter role authenticator in database %I set pgrst.db_pre_request = %L',
    current_database(),'public.movo_check_session');
end $$;

-- Existing independently authorized shortcuts have no safe device-to-session
-- mapping. Retain those until a verified registration associates the key.
-- Newly linked keys stop working as soon as their login disappears.
alter table public.movo_automation_tokens add column session_handle text
  check(session_handle is null or session_handle ~ '^[a-f0-9]{64}$');

create function public.movo_automation_session_active(p_token_hash text) returns boolean
language plpgsql volatile security definer set search_path = '' as $$
declare uid uuid; linked text;
begin
  select t.user_id,t.session_handle into uid,linked from public.movo_automation_tokens t
    where t.token_hash=p_token_hash and t.active for share;
  if not found then return false; end if;
  if linked is null then return true; end if;
  perform 1 from auth.sessions s where s.user_id=uid and movo_session_guard.handle(uid,s.id)=linked
    and (s.not_after is null or s.not_after>clock_timestamp()) for key share;
  return found;
end $$;
revoke all on function public.movo_automation_session_active(text) from public,anon,authenticated,service_role;
grant execute on function public.movo_automation_session_active(text) to service_role;

-- The API checks before reading a wallet. The insert-time guard holds a lock
-- through commit to close the gap between a preflight and a concurrent revoke.
create function movo_session_guard.check_automation() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not public.movo_automation_session_active(new.token_hash) then
    raise exception 'token_invalid' using errcode='28000';
  end if;
  return new;
end $$;
revoke all on function movo_session_guard.check_automation() from public,anon,authenticated,service_role;
create trigger movo_linked_session before insert on public.movo_automation_events
  for each row execute function movo_session_guard.check_automation();
create trigger movo_linked_session before insert on public.movo_automation_inbox
  for each row execute function movo_session_guard.check_automation();

-- Return non-credential handles, coarse device types and times. Never expose
-- bearer tokens, refresh tokens, provider session IDs, IPs or raw user agents.
create function movo_session_guard.handle(p_user uuid,p_session uuid) returns text
language sql immutable strict set search_path = '' as $$
  select encode(sha256(convert_to(p_user::text||'/'||p_session::text,'UTF8')),'hex')
$$;
revoke all on function movo_session_guard.handle(uuid,uuid) from public,anon,authenticated,service_role;

create function public.movo_device_sessions() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if not movo_session_guard.live() then raise sqlstate 'PT401' using message='movo_session_revoked'; end if;
  return jsonb_build_object('owner',uid,'devices',(
    select coalesce(jsonb_agg(jsonb_build_object(
      'id',movo_session_guard.handle(uid,s.id),
      'current',s.id::text=auth.jwt()->>'session_id',
      'type',case
        when s.user_agent ilike '%ipad%' then 'ipad'
        when s.user_agent ilike '%iphone%' then 'iphone'
        when s.user_agent ilike '%android%' then 'android'
        when s.user_agent ilike '%macintosh%' then 'mac'
        when s.user_agent ilike '%windows%' then 'windows'
        when s.user_agent ilike '%linux%' then 'linux'
        else 'other' end,
      'started',s.created_at,'updated',coalesce(s.updated_at,s.created_at))
      order by (s.id::text=auth.jwt()->>'session_id') desc,s.created_at desc,s.id),'[]'::jsonb)
    from auth.sessions s where s.user_id=uid and (s.not_after is null or s.not_after>statement_timestamp())
  ));
end $$;

-- 'local', 'others' and 'global' remain provider signOut scopes. For a single
-- OTHER device, delete only the live owner's chosen Auth session in this
-- transaction. The verified Auth FK removes all its refresh-token generations.
create function public.movo_revoke_device(p_device text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare uid uuid := auth.uid(); removed integer;
begin
  if uid is null or p_device is null or p_device !~ '^[a-f0-9]{64}$' then
    raise exception 'device_unavailable' using errcode='22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('movo-device:'||uid::text,0));
  perform 1 from auth.sessions s where s.user_id=uid and s.id::text=auth.jwt()->>'session_id'
    and (s.not_after is null or s.not_after>clock_timestamp()) for key share;
  if not found then raise sqlstate 'PT401' using message='movo_session_revoked'; end if;
  delete from auth.sessions s where s.user_id=uid and s.id::text<>auth.jwt()->>'session_id'
    and movo_session_guard.handle(uid,s.id)=p_device;
  get diagnostics removed = row_count;
  if removed<>1 then raise exception 'device_unavailable' using errcode='22023'; end if;
  return jsonb_build_object('owner',uid,'removed',true);
end $$;

-- A tiny owner-only value for polling and optional Realtime. No amounts,
-- merchants, notes, asset references or session data are broadcast.
create table public.movo_workspace_changes (
  user_id uuid primary key references auth.users(id) on delete cascade,
  version uuid not null default gen_random_uuid()
);
alter table public.movo_workspace_changes enable row level security;
revoke all on public.movo_workspace_changes from public,anon,authenticated,service_role;
grant select on public.movo_workspace_changes to authenticated;
create policy workspace_change_owner on public.movo_workspace_changes for select to authenticated
  using (user_id=(select auth.uid()));

create table movo_session_guard.deletions (
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check(kind in ('transactions','financial_accounts')),
  record_id uuid not null,
  primary key(user_id,kind,record_id)
);
revoke all on movo_session_guard.deletions from public,anon,authenticated,service_role;

create function movo_session_guard.changed() returns trigger
language plpgsql security definer set search_path = '' as $$
declare uid uuid; rid uuid;
begin
  if tg_op='DELETE' then uid:=old.user_id; else uid:=new.user_id; end if;
  if uid is null or not exists(select 1 from auth.users where id=uid) then return null; end if;
  if tg_table_name in ('transactions','financial_accounts') then
    if tg_op='DELETE' then
      rid:=old.id;
      insert into movo_session_guard.deletions(user_id,kind,record_id)
        values(uid,tg_table_name,rid) on conflict do nothing;
    elsif tg_op='INSERT' then
      delete from movo_session_guard.deletions d where d.user_id=uid and d.kind=tg_table_name and d.record_id=new.id;
    end if;
  end if;
  insert into public.movo_workspace_changes(user_id) values(uid)
    on conflict(user_id) do update set version=excluded.version;
  return null;
end $$;
revoke all on function movo_session_guard.changed() from public,anon,authenticated,service_role;

do $$
declare rel text; tbl record;
begin
  foreach rel in array array[
    'financial_accounts','transactions','accounting_postings','budgets','user_preferences',
    'financial_loans','loan_events','financial_receivables','receivable_events',
    'financial_bills','bill_occurrences','bill_payments','savings_goals','goal_allocations',
    'plan_funding_allocations','allocation_events','scheduled_transactions',
    'payment_reminder_preferences','payment_reminder_events','payment_attempts','movo_automation_inbox'
  ] loop
    if not exists(select 1 from information_schema.columns where table_schema='public'
       and table_name=rel and column_name='user_id' and data_type='uuid') then
      raise exception 'Missing owner column on %',rel;
    end if;
    execute format('create trigger movo_change after insert or update or delete on public.%I
                    for each row execute function movo_session_guard.changed()',rel);
  end loop;
  -- Storage and Realtime do not run PostgREST pre-request hooks. Narrow the
  -- existing policies, never replace the owner, plan or sharing conditions.
  for tbl in select n.nspname,c.relname from pg_class c join pg_namespace n on n.oid=c.relnamespace
    where c.relkind in ('r','p') and c.relrowsecurity
    and (n.nspname='public' or (n.nspname='storage' and c.relname='objects'))
    order by n.nspname,c.relname
  loop
    execute format('create policy movo_session_required on %I.%I as restrictive for all to authenticated
      using ((select movo_session_guard.live())) with check ((select movo_session_guard.live()))',tbl.nspname,tbl.relname);
  end loop;
  if exists(select 1 from pg_publication where pubname='supabase_realtime' and not puballtables) and
     not exists(select 1 from pg_publication_tables where pubname='supabase_realtime'
       and schemaname='public' and tablename='movo_workspace_changes') then
    alter publication supabase_realtime add table public.movo_workspace_changes;
  end if;
end $$;

create function public.movo_sync_pulse() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if not movo_session_guard.live() then raise sqlstate 'PT401' using message='movo_session_revoked'; end if;
  return jsonb_build_object('owner',uid,'session',
    movo_session_guard.handle(uid,(auth.jwt()->>'session_id')::uuid),'version',
    (select v.version from public.movo_workspace_changes v where v.user_id=uid));
end $$;

create function public.movo_confirm_deletions(p_group text,p_ids uuid[]) returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  if not movo_session_guard.live() then raise sqlstate 'PT401' using message='movo_session_revoked'; end if;
  if p_ids is null or cardinality(p_ids) not between 1 and 500 or p_group is null or p_group not in ('transactions','financial_accounts') then
    return false;
  end if;
  return not exists(select 1 from unnest(p_ids) id where not exists(
    select 1 from movo_session_guard.deletions d
    where d.user_id=auth.uid() and d.kind=p_group and d.record_id=id
  ));
end $$;

revoke all on function public.movo_device_sessions(),public.movo_revoke_device(text),
  public.movo_sync_pulse(),public.movo_confirm_deletions(text,uuid[]) from public,anon,authenticated,service_role;
grant execute on function public.movo_device_sessions(),public.movo_revoke_device(text),
  public.movo_sync_pulse(),public.movo_confirm_deletions(text,uuid[]) to authenticated;
notify pgrst,'reload schema';
notify pgrst,'reload config';
commit;
