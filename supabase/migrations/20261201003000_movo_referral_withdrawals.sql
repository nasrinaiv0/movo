begin;

-- Pending liabilities must be resolved before erasure. Terminal rows retain only
-- the accounting record; QR ciphertext and digest are destroyed on settlement.
create table public.movo_referral_withdrawals (
  id uuid primary key,
  user_id uuid references auth.users(id) on delete set null,
  points integer not null check (points between 1000 and 100000 and points % 1000 = 0),
  amount_centavos integer generated always as (points * 10) stored,
  state text not null default 'pending' check (state in ('pending','approved','processing','paid','rejected')),
  qr_envelope text check (length(qr_envelope) between 40 and 1500),
  qr_digest text check (qr_digest ~ '^[0-9a-f]{64}$'),
  processing_actor uuid,
  payout_reference text unique check (payout_reference ~ '^[A-Z0-9-]{6,80}$'),
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  check (user_id is not null or state in ('paid','rejected')),
  check ((state in ('pending','approved','processing') and qr_envelope is not null and qr_digest is not null)
     or (state in ('paid','rejected') and qr_envelope is null and qr_digest is null)),
  check ((state='paid')=(payout_reference is not null)),
  check (state not in ('processing','paid') or processing_actor is not null)
);
create unique index movo_withdrawal_one_open on public.movo_referral_withdrawals(user_id)
  where state in ('pending','approved','processing');
create index movo_withdrawal_owner on public.movo_referral_withdrawals(user_id,created_at desc);
create table public.movo_referral_withdrawal_events (
  id uuid primary key default gen_random_uuid(),
  withdrawal_id uuid not null references public.movo_referral_withdrawals(id),
  actor_id uuid not null,
  action text not null check (action in ('request','approve','begin','reject','paid','failed','qr_view')),
  created_at timestamptz not null default clock_timestamp()
);
alter table public.movo_referral_withdrawals enable row level security;
alter table public.movo_referral_withdrawal_events enable row level security;
revoke all on public.movo_referral_withdrawals,public.movo_referral_withdrawal_events from public,anon,authenticated,service_role;
grant select,insert,update on public.movo_referral_withdrawals to service_role;
grant select,insert on public.movo_referral_withdrawal_events to service_role;

-- Owner-reviewed eligibility; no IP, locale, QR payload or client claim is proof of residence.
create table public.movo_withdrawal_eligibility (
 user_id uuid primary key references auth.users(id) on delete cascade,
 country text not null check(country='PH'),
 verified_by uuid not null,
 verified_at timestamptz not null default clock_timestamp(),
 expires_at timestamptz not null,
 revoked_at timestamptz,
 check(expires_at>verified_at)
);
alter table public.movo_withdrawal_eligibility enable row level security;
revoke all on public.movo_withdrawal_eligibility from public,anon,authenticated,service_role;
grant select on public.movo_withdrawal_eligibility to service_role;
create function public.movo_withdrawal_eligible(p_user_id uuid) returns boolean
language sql stable security invoker set search_path='' as $eligible$
 select exists(select 1 from public.movo_withdrawal_eligibility where user_id=p_user_id and country='PH'
   and revoked_at is null and expires_at>statement_timestamp())
$eligible$;
revoke all on function public.movo_withdrawal_eligible(uuid) from public,anon,authenticated;
grant execute on function public.movo_withdrawal_eligible(uuid) to service_role;
-- Serialize privileged enrollment/revocation with new requests and owner transitions.
-- This trigger also covers manual administrator SQL; no API grants for writes.
create function public.movo_lock_withdrawal_eligibility() returns trigger
language plpgsql security invoker set search_path='' as $eligibility_lock$
declare uid uuid;
begin
 if tg_op='DELETE' then uid:=old.user_id; else uid:=new.user_id; end if;
 if tg_op='UPDATE' and new.user_id is distinct from old.user_id then raise exception 'eligibility_owner_immutable'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('movo-points-owner:'||uid::text,0));
 if tg_op='DELETE' then return old; end if;
 return new;
end $eligibility_lock$;
revoke all on function public.movo_lock_withdrawal_eligibility() from public,anon,authenticated,service_role;
create trigger movo_lock_withdrawal_eligibility before insert or update on public.movo_withdrawal_eligibility
for each row execute function public.movo_lock_withdrawal_eligibility();
-- Auth cascade deletes must not take a new lock in reverse order; account erasure
-- is already serialized with new withdrawal liabilities by the erasure guard.

-- Enrollment is an offline, privileged compliance operation, not a user-controlled setting.
-- Before enabling rollout, establish approved evidence/custody and revocation procedures.
-- No eligibility rows are seeded by this migration.

-- Serialize erasure and new cash liabilities before any private storage is removed.
create function public.movo_guard_erasure_withdrawals() returns trigger
language plpgsql security invoker set search_path='' as $guard$
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('movo-points-owner:'||new.user_id::text,0));
  if exists(select 1 from public.movo_referral_withdrawals where user_id=new.user_id and state in ('pending','approved','processing'))
    then raise exception 'withdrawal_pending'; end if;
  return new;
end $guard$;
revoke all on function public.movo_guard_erasure_withdrawals() from public,anon,authenticated;
grant execute on function public.movo_guard_erasure_withdrawals() to service_role;
create trigger movo_guard_erasure_withdrawals before insert on public.movo_account_erasure_requests
for each row execute function public.movo_guard_erasure_withdrawals();

-- Single canonical balance: the existing plan redemption and campaign award
-- functions already use this balance under the same per-account advisory lock.
create or replace function public.movo_referral_points_balance(p_user_id uuid) returns integer
language sql stable security invoker set search_path='' as $$
  select (coalesce((select sum(points) from public.movo_referral_points_ledger where beneficiary_id=p_user_id),0)
   +coalesce((select sum(points) from public.movo_reward_code_claims where user_id=p_user_id),0)
   -coalesce((select sum(points) from public.movo_referral_point_redemptions where user_id=p_user_id),0)
   -coalesce((select sum(points) from public.movo_referral_withdrawals where user_id=p_user_id and state<>'rejected'),0))::integer
$$;
revoke all on function public.movo_referral_points_balance(uuid) from public,anon,authenticated;
grant execute on function public.movo_referral_points_balance(uuid) to service_role;

create function public.movo_request_referral_withdrawal(p_user_id uuid,p_id uuid,p_points integer,p_envelope text,p_digest text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare w public.movo_referral_withdrawals;
begin
  if auth.jwt()->>'role' is distinct from 'service_role' then raise exception 'service_role_required' using errcode='42501'; end if;
  if p_id is null or p_points is null or p_points not between 1000 and 100000 or p_points%1000<>0
     or p_envelope is null or length(p_envelope) not between 40 and 1500 or p_digest is null or p_digest !~ '^[0-9a-f]{64}$'
    then raise exception 'invalid_withdrawal'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('movo-points-owner:'||p_user_id::text,0));
  if exists(select 1 from public.movo_account_erasure_requests where user_id=p_user_id) then raise exception 'account_erasure_pending'; end if;
  if not public.movo_referral_verified_account(p_user_id) then raise exception 'verified_account_required'; end if;
  select * into w from public.movo_referral_withdrawals where id=p_id;
  if found then
    if w.user_id is distinct from p_user_id or w.points<>p_points or (w.qr_digest is not null and w.qr_digest<>p_digest)
      then raise exception 'withdrawal_conflict'; end if;
    return jsonb_build_object('id',w.id,'state',w.state,'points',public.movo_referral_points_balance(p_user_id),'amountCentavos',w.amount_centavos);
  end if;
  if not public.movo_withdrawal_eligible(p_user_id) then raise exception 'withdrawal_region_ineligible'; end if;
  if exists(select 1 from public.movo_referral_withdrawals where user_id=p_user_id and state in ('pending','approved','processing'))
    then raise exception 'withdrawal_pending'; end if;
  if public.movo_referral_points_balance(p_user_id)<p_points then raise exception 'not_enough_points'; end if;
  insert into public.movo_referral_withdrawals(id,user_id,points,qr_envelope,qr_digest)
    values(p_id,p_user_id,p_points,p_envelope,p_digest) returning * into w;
  insert into public.movo_referral_withdrawal_events(withdrawal_id,actor_id,action) values(w.id,p_user_id,'request');
  return jsonb_build_object('id',w.id,'state',w.state,'points',public.movo_referral_points_balance(p_user_id),'amountCentavos',w.amount_centavos);
end $$;

-- The caller must be authenticated and MFA-verified by the existing owner API.
-- External payment is deliberately manual; processing claims an exclusive actor.
create function public.movo_transition_referral_withdrawal(p_id uuid,p_actor uuid,p_action text,p_expected text,p_reference text default null)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare w public.movo_referral_withdrawals; uid uuid; next_state text;
begin
  if auth.jwt()->>'role' is distinct from 'service_role' then raise exception 'service_role_required' using errcode='42501'; end if;
  if p_actor is null then raise exception 'invalid_withdrawal'; end if;
  select user_id into uid from public.movo_referral_withdrawals where id=p_id;
  if uid is null then raise exception 'withdrawal_conflict'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('movo-points-owner:'||uid::text,0));
  select * into w from public.movo_referral_withdrawals where id=p_id for update;
  if w.user_id is distinct from uid or w.state is distinct from p_expected then raise exception 'withdrawal_conflict'; end if;
  if p_action='approve' and w.state='pending' then next_state:='approved';
  elsif p_action='begin' and w.state='approved' then next_state:='processing';
  elsif p_action='reject' and w.state in ('pending','approved') then next_state:='rejected';
  elsif p_action='paid' and w.state='processing' and w.processing_actor=p_actor
       and p_reference ~ '^[A-Z0-9-]{6,80}$' then next_state:='paid';
  elsif p_action='failed' and w.state='processing' and w.processing_actor=p_actor then next_state:='rejected';
  else raise exception 'withdrawal_conflict'; end if;
  if next_state in ('approved','processing') and not public.movo_withdrawal_eligible(uid) then raise exception 'withdrawal_region_ineligible'; end if;
  if next_state in ('approved','processing') and public.movo_referral_points_balance(uid)<0 then raise exception 'not_enough_points'; end if;
  update public.movo_referral_withdrawals set state=next_state,updated_at=clock_timestamp(),
    processing_actor=case when next_state='processing' then p_actor else processing_actor end,
    payout_reference=case when next_state='paid' then p_reference else null end,
    qr_envelope=case when next_state in ('paid','rejected') then null else qr_envelope end,
    qr_digest=case when next_state in ('paid','rejected') then null else qr_digest end
    where id=p_id;
  insert into public.movo_referral_withdrawal_events(withdrawal_id,actor_id,action) values(p_id,p_actor,p_action);
  return jsonb_build_object('id',p_id,'state',next_state);
end $$;

-- Forward replacement keeps the deployed compatibility RPC name and existing ledger.
create function public.movo_referral_code_used(p_user_id uuid) returns boolean
language sql stable security invoker set search_path='' as $code_used$
 select exists(select 1 from public.movo_reward_code_claims where user_id=p_user_id)
$code_used$;
revoke all on function public.movo_referral_code_used(uuid) from public,anon,authenticated;
grant execute on function public.movo_referral_code_used(uuid) to service_role;

create or replace function public.movo_claim_reward_code(p_user_id uuid, p_code_hash text) returns jsonb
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
  if exists(select 1 from public.movo_account_erasure_requests where user_id=p_user_id) then
    return jsonb_build_object('error','account_erasure_pending');
  end if;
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

  -- A verified account may claim only one developer-issued referral code.
  -- Same-code retries remain idempotent; a different code cannot award more points.
  if public.movo_referral_code_used(p_user_id) then
    return jsonb_build_object('error','referral_code_already_used');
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

create function public.movo_referral_withdrawals_ready() returns boolean
language sql stable security invoker set search_path='' as $$
 select to_regclass('public.movo_referral_withdrawals') is not null
    and to_regprocedure('public.movo_request_referral_withdrawal(uuid,uuid,integer,text,text)') is not null
    and to_regprocedure('public.movo_claim_reward_code(uuid,text)') is not null
    and to_regprocedure('public.movo_withdrawal_eligible(uuid)') is not null
    and to_regprocedure('public.movo_referral_code_used(uuid)') is not null
$$;
revoke all on function public.movo_request_referral_withdrawal(uuid,uuid,integer,text,text),
 public.movo_transition_referral_withdrawal(uuid,uuid,text,text,text),public.movo_referral_withdrawals_ready() from public,anon,authenticated;
grant execute on function public.movo_request_referral_withdrawal(uuid,uuid,integer,text,text),
 public.movo_transition_referral_withdrawal(uuid,uuid,text,text,text),public.movo_referral_withdrawals_ready() to service_role;
commit;
