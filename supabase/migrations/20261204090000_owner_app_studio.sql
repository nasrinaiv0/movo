-- MOVO owner studio (2026-12-04): settings the owner changes without a release, and store figures the owner records.
-- Requires 20261108232950_owner_console_security_audit.sql and 20261109000432_owner_operations_workspaces.sql.
--
--   movo_app_config          owner-managed settings. Clients (anon and authenticated) may READ only the public keys
--                            (holiday theme, Home announcement, rating request rules, loading screen); nobody but the service role
--                            writes, and only through movo_owner_config_set, which audits every change.
--   movo_owner_store_metrics downloads and ratings the owner copies from App Store Connect / Google Play Console.
--                            Service role only; never visible to clients.
-- Values are validated again by the owner API (src/lib/appConfigRules.js) and by the app after reading.
begin;

create table if not exists public.movo_app_config (
  key text primary key check (key in ('seasonal_theme','announcement','review_prompt','loading_screen','owner_dashboard')),
  value jsonb not null check (jsonb_typeof(value) = 'object' and pg_column_size(value) <= 8192),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);
create index if not exists movo_app_config_updated_by_idx on public.movo_app_config(updated_by);
alter table public.movo_app_config enable row level security;
revoke all on public.movo_app_config from public, anon, authenticated;
-- Column grants: clients can see the setting and when it changed, never who changed it.
grant select (key, value, updated_at) on public.movo_app_config to anon, authenticated;
grant select, insert, update on public.movo_app_config to service_role;
drop policy if exists movo_app_config_public_read on public.movo_app_config;
create policy movo_app_config_public_read on public.movo_app_config
  for select to anon, authenticated
  using (key in ('seasonal_theme','announcement','review_prompt','loading_screen'));

create table if not exists public.movo_owner_store_metrics (
  id uuid primary key default gen_random_uuid(),
  platform text not null check (platform in ('apple','google')),
  recorded_on date not null,
  downloads bigint check (downloads is null or downloads between 0 and 1000000000000),
  rating numeric(3,2) check (rating is null or rating between 0 and 5),
  ratings_count bigint check (ratings_count is null or ratings_count between 0 and 1000000000000),
  reviews_count bigint check (reviews_count is null or reviews_count between 0 and 1000000000000),
  note text not null default '' check (length(note) <= 300),
  created_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  unique (platform, recorded_on)
);
create index if not exists movo_owner_store_metrics_created_by_idx on public.movo_owner_store_metrics(created_by);
alter table public.movo_owner_store_metrics enable row level security;
revoke all on public.movo_owner_store_metrics from public, anon, authenticated;
grant select, insert, update, delete on public.movo_owner_store_metrics to service_role;

alter table public.movo_owner_audit_log drop constraint if exists movo_owner_audit_log_action_check;
alter table public.movo_owner_audit_log add constraint movo_owner_audit_log_action_check
  check (action in ('grant','revoke','work_create','work_update','config_update','store_metric_save','store_metric_delete'));

-- Saves one setting when nobody changed it since the owner loaded it (p_expected: the updated_at they saw, or null
-- when the setting was never saved). Returns the new updated_at, or null when it changed meanwhile.
create or replace function public.movo_owner_config_set(
  p_actor uuid, p_key text, p_value jsonb, p_expected timestamptz
) returns timestamptz language plpgsql security invoker set search_path = ''
as $$
declare v_at timestamptz := clock_timestamp(); v_rows integer;
begin
  if (select auth.jwt()->>'role') is distinct from 'service_role' then
    raise exception 'service_role_required' using errcode = '42501';
  end if;
  if not exists(select 1 from auth.users where id = p_actor)
     or p_key not in ('seasonal_theme','announcement','review_prompt','loading_screen','owner_dashboard')
     or p_value is null or jsonb_typeof(p_value) <> 'object' or pg_column_size(p_value) > 8192 then
    raise exception 'invalid_config' using errcode = '22023';
  end if;
  if p_expected is null then
    insert into public.movo_app_config(key, value, updated_at, updated_by)
    values (p_key, p_value, v_at, p_actor)
    on conflict (key) do nothing;
  else
    update public.movo_app_config set value = p_value, updated_at = v_at, updated_by = p_actor
    where key = p_key and updated_at = p_expected;
  end if;
  get diagnostics v_rows = row_count;
  if v_rows = 0 then return null; end if;
  insert into public.movo_owner_audit_log(actor_user_id, action, details)
  values (p_actor, 'config_update', jsonb_build_object('key', p_key, 'value', p_value));
  return v_at;
end $$;
revoke all on function public.movo_owner_config_set(uuid,text,jsonb,timestamptz) from public, anon, authenticated;
grant execute on function public.movo_owner_config_set(uuid,text,jsonb,timestamptz) to service_role;

-- Records (or corrects) the figures for one store on one day.
create or replace function public.movo_owner_store_metric_save(
  p_actor uuid, p_platform text, p_day date, p_downloads bigint, p_rating numeric,
  p_ratings bigint, p_reviews bigint, p_note text
) returns uuid language plpgsql security invoker set search_path = ''
as $$
declare v_id uuid;
begin
  if (select auth.jwt()->>'role') is distinct from 'service_role' then
    raise exception 'service_role_required' using errcode = '42501';
  end if;
  if not exists(select 1 from auth.users where id = p_actor)
     or p_platform not in ('apple','google') or p_day is null or p_day > current_date + 1
     or p_day < date '2020-01-01' or length(coalesce(p_note,'')) > 300
     or (p_downloads is null and p_rating is null and p_ratings is null and p_reviews is null) then
    raise exception 'invalid_store_metric' using errcode = '22023';
  end if;
  insert into public.movo_owner_store_metrics(platform, recorded_on, downloads, rating, ratings_count, reviews_count, note, created_by, updated_at)
  values (p_platform, p_day, p_downloads, p_rating, p_ratings, p_reviews, coalesce(btrim(p_note),''), p_actor, clock_timestamp())
  on conflict (platform, recorded_on) do update set downloads = excluded.downloads, rating = excluded.rating,
    ratings_count = excluded.ratings_count, reviews_count = excluded.reviews_count, note = excluded.note,
    created_by = excluded.created_by, updated_at = excluded.updated_at
  returning id into v_id;
  insert into public.movo_owner_audit_log(actor_user_id, action, details)
  values (p_actor, 'store_metric_save', jsonb_build_object('id', v_id, 'platform', p_platform, 'day', p_day));
  return v_id;
end $$;
revoke all on function public.movo_owner_store_metric_save(uuid,text,date,bigint,numeric,bigint,bigint,text) from public, anon, authenticated;
grant execute on function public.movo_owner_store_metric_save(uuid,text,date,bigint,numeric,bigint,bigint,text) to service_role;

create or replace function public.movo_owner_store_metric_delete(p_actor uuid, p_id uuid)
returns boolean language plpgsql security invoker set search_path = ''
as $$
declare v_platform text; v_day date;
begin
  if (select auth.jwt()->>'role') is distinct from 'service_role' then
    raise exception 'service_role_required' using errcode = '42501';
  end if;
  if not exists(select 1 from auth.users where id = p_actor) or p_id is null then
    raise exception 'invalid_store_metric' using errcode = '22023';
  end if;
  delete from public.movo_owner_store_metrics where id = p_id returning platform, recorded_on into v_platform, v_day;
  if not found then return false; end if;
  insert into public.movo_owner_audit_log(actor_user_id, action, details)
  values (p_actor, 'store_metric_delete', jsonb_build_object('id', p_id, 'platform', v_platform, 'day', v_day));
  return true;
end $$;
revoke all on function public.movo_owner_store_metric_delete(uuid,uuid) from public, anon, authenticated;
grant execute on function public.movo_owner_store_metric_delete(uuid,uuid) to service_role;
commit;
