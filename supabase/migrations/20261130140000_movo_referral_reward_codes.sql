begin;

create table public.movo_reward_codes (
  id uuid primary key default gen_random_uuid(),
  code_hash text not null unique check (code_hash ~ '^[0-9a-f]{64}$'),
  points integer not null check (points between 1 and 750),
  max_claims integer not null check (max_claims > 0),
  claims_count integer not null default 0 check (claims_count between 0 and max_claims),
  enabled boolean not null default true,
  expires_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.movo_reward_code_claims (
  code_id uuid not null references public.movo_reward_codes(id),
  user_id uuid not null references auth.users(id) on delete cascade,
  points integer not null check (points between 1 and 750),
  claimed_at timestamptz not null default now(),
  primary key (code_id, user_id)
);
create index movo_reward_code_claims_user_idx on public.movo_reward_code_claims(user_id);

create table public.movo_reward_code_rate_limits (
  user_id uuid primary key references auth.users(id) on delete cascade,
  window_started_at timestamptz not null,
  attempts integer not null check (attempts between 1 and 10)
);

alter table public.movo_reward_codes enable row level security;
alter table public.movo_reward_code_claims enable row level security;
alter table public.movo_reward_code_rate_limits enable row level security;
revoke all on public.movo_reward_codes, public.movo_reward_code_claims, public.movo_reward_code_rate_limits
  from public, anon, authenticated, service_role;
grant select, update on public.movo_reward_codes to service_role;
grant select, insert on public.movo_reward_code_claims to service_role;
grant select, insert, update on public.movo_reward_code_rate_limits to service_role;

create or replace function public.movo_referral_points_balance(p_user_id uuid) returns integer
language sql stable security invoker set search_path = '' as $$
  select (coalesce((select sum(points) from public.movo_referral_points_ledger where beneficiary_id = p_user_id), 0)
    + coalesce((select sum(points) from public.movo_reward_code_claims where user_id = p_user_id), 0)
    - coalesce((select sum(points) from public.movo_referral_point_redemptions where user_id = p_user_id), 0))::integer
$$;

create function public.movo_claim_reward_code(p_user_id uuid, p_code_hash text) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  v_code public.movo_reward_codes;
  v_award integer;
  v_now timestamptz;
begin
  if auth.jwt()->>'role' is distinct from 'service_role' then
    raise exception 'service_role_required' using errcode = '42501';
  end if;
  if not public.movo_referral_verified_account(p_user_id) then
    return jsonb_build_object('error', 'verified_account_required');
  end if;
  if p_code_hash is null or p_code_hash !~ '^[0-9a-f]{64}$' then
    return jsonb_build_object('error', 'invalid_reward_code');
  end if;

  -- Use the same account lock as point spending and referral grants.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('movo-points-owner:' || p_user_id::text, 0));
  v_now := clock_timestamp();
  insert into public.movo_reward_code_rate_limits as limits (user_id, window_started_at, attempts)
    values (p_user_id, v_now, 1)
  on conflict (user_id) do update
    set window_started_at = case when limits.window_started_at <= v_now - interval '1 hour' then v_now else limits.window_started_at end,
        attempts = case when limits.window_started_at <= v_now - interval '1 hour' then 1 else limits.attempts + 1 end
    where limits.window_started_at <= v_now - interval '1 hour' or limits.attempts < 10;
  if not found then return jsonb_build_object('error', 'too_many_attempts'); end if;

  -- Lock the campaign before reading or modifying its global cap.
  select * into v_code from public.movo_reward_codes where code_hash = p_code_hash for update;
  if not found then return jsonb_build_object('error', 'invalid_reward_code'); end if;

  select points into v_award from public.movo_reward_code_claims where code_id = v_code.id and user_id = p_user_id;
  if found then
    return jsonb_build_object('alreadyClaimed', true, 'pointsAdded', 0,
      'points', public.movo_referral_points_balance(p_user_id));
  end if;

  if not v_code.enabled or (v_code.expires_at is not null and v_code.expires_at <= clock_timestamp())
      or v_code.claims_count >= v_code.max_claims then
    return jsonb_build_object('error', 'invalid_reward_code');
  end if;

  insert into public.movo_reward_code_claims (code_id, user_id, points)
    values (v_code.id, p_user_id, v_code.points);
  update public.movo_reward_codes set claims_count = claims_count + 1 where id = v_code.id;

  return jsonb_build_object('alreadyClaimed', false, 'pointsAdded', v_code.points,
    'points', public.movo_referral_points_balance(p_user_id));
end $$;

revoke all on function public.movo_claim_reward_code(uuid, text) from public, anon, authenticated;
grant execute on function public.movo_claim_reward_code(uuid, text) to service_role;

commit;
