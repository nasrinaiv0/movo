-- Disposable regression fixture only. Never install this on Supabase.
do $$ begin
  if not exists(select 1 from pg_roles where rolname='authenticator') then
    create role authenticator noinherit;
  end if;
end $$;
create table auth.sessions(
  id uuid primary key,user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz default now(), updated_at timestamptz, not_after timestamptz, user_agent text
);
create table auth.refresh_tokens(
  id bigint generated always as identity primary key, session_id uuid references auth.sessions(id) on delete cascade
);
