begin;

-- Block both new plan redemption and replay once erasure is pending; preserve
-- canonical balance, pricing, lock order, idempotency and service-only grants.
create or replace function public.movo_redeem_referral_points(p_user_id uuid, p_months integer, p_tier text, p_request_id uuid)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare v_balance integer; v_starts timestamptz; v_expires timestamptz; v_cost integer; v_existing public.movo_referral_point_redemptions;
begin
  if auth.jwt()->>'role' is distinct from 'service_role' then raise exception 'service_role_required' using errcode='42501'; end if;
  if p_months is null or p_months < 1 or p_months > 12 then raise exception 'invalid_months'; end if;
  v_cost := case p_tier when 'pro' then 500 when 'pro_plus' then 750 end;
  if v_cost is null then raise exception 'invalid_reward_tier'; end if;
  if p_request_id is null then raise exception 'invalid_redemption_request'; end if;
  -- Match the store's lock order before checking paid access, then serialize with ledger changes.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('movo-trial:'||p_user_id::text,0));
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('movo-points-owner:'||p_user_id::text,0));
  -- The erasure request trigger holds this same lock. Check only after locking.
  if exists(select 1 from public.movo_account_erasure_requests where user_id=p_user_id) then
    raise exception 'account_erasure_pending' using errcode='42501';
  end if;
  if not public.movo_referral_verified_account(p_user_id) then raise exception 'verified_account_required'; end if;
  select * into v_existing from public.movo_referral_point_redemptions where user_id=p_user_id and request_id=p_request_id;
  if found then
    if v_existing.tier <> p_tier or v_existing.months <> p_months then raise exception 'redemption_request_conflict'; end if;
    return jsonb_build_object('redeemedMonths',p_months,'tier',p_tier,'startsAt',v_existing.starts_at,
      'expiresAt',v_existing.expires_at,'points',public.movo_referral_points_balance(p_user_id));
  end if;
  v_balance := public.movo_referral_points_balance(p_user_id);
  if v_balance < p_months * v_cost then raise exception 'not_enough_points'; end if;
  -- A store term can renew before a reward starts. Keep the points available until the store term ends.
  if exists(select 1 from public.movo_store_entitlements where user_id=p_user_id and environment='production'
      and status in ('active','canceled','grace_period') and expires_at>now()) then
    raise exception 'store_plan_active';
  end if;
  select greatest(now(),
    (select max(expires_at) from public.movo_referral_point_redemptions where user_id = p_user_id),
    (select trial_expires_at from public.movo_plan_grants where user_id = p_user_id and trial_expires_at > now()),
    (select reward_expires_at from public.movo_plan_grants where user_id = p_user_id and reward_started_at <= now() and reward_expires_at > now()),
    (select max(expires_at) from public.movo_manual_plan_grants where user_id = p_user_id and revoked_at is null and expires_at > now()))
  into v_starts;
  v_expires := v_starts + pg_catalog.make_interval(months => p_months);
  insert into public.movo_referral_point_redemptions(user_id, months, points, tier, starts_at, expires_at, request_id)
  values (p_user_id, p_months, p_months * v_cost, p_tier, v_starts, v_expires, p_request_id);
  return jsonb_build_object('redeemedMonths', p_months, 'tier', p_tier, 'startsAt', v_starts, 'expiresAt', v_expires,
    'points', public.movo_referral_points_balance(p_user_id));
end $$;

revoke all on function public.movo_redeem_referral_points(uuid,integer,text,uuid) from public,anon,authenticated;
grant execute on function public.movo_redeem_referral_points(uuid,integer,text,uuid) to service_role;

commit;
