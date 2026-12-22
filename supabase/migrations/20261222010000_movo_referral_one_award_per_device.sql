-- One device earns referral signup points once, ever (owner, 2026-12-22), whoever signs in on it.
begin;

-- Holds a one-way hash of an app-scoped device identifier, never the account: deleting an account must not make
-- the same phone count as new again.
create table public.movo_referral_devices (
  device_hash text primary key check (device_hash ~ '^[0-9a-f]{64}$'),
  platform text not null check (platform in ('ios','android')),
  first_used_at timestamptz not null default now()
);
alter table public.movo_referral_devices enable row level security;
revoke all on public.movo_referral_devices from public, anon, authenticated;
grant all on public.movo_referral_devices to service_role;

-- Confirmed on a device that had already been used: closed without points, and not waiting for review.
alter table public.movo_referral_claims add column device_already_used boolean not null default false;

create or replace function public.movo_award_referral_upgrade(p_entitlement_id uuid,p_user_id uuid)
returns void language plpgsql security invoker set search_path='' as $$
declare v_claim public.movo_referral_claims; v_owner uuid;
begin
  if auth.jwt()->>'role' is distinct from 'service_role' then raise exception 'service_role_required' using errcode='42501'; end if;
  select * into v_claim from public.movo_referral_claims where referred_id=p_user_id for update;
  if v_claim.id is null or v_claim.native_verified_at is null or v_claim.review_required or v_claim.device_already_used then return; end if;
  if not exists(select 1 from public.movo_store_entitlements
    where id=p_entitlement_id and user_id=p_user_id and environment='production'
    and paid_verified=true and status in ('active','canceled','grace_period') and expires_at>now()) then return; end if;
  for v_owner in select x from unnest(array[p_user_id, v_claim.referrer_id]) x where x is not null order by x loop
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('movo-points-owner:'||v_owner::text,0));
  end loop;
  insert into public.movo_referral_points_ledger(claim_id,referrer_id,referred_id,event_kind,points,source_entitlement_id)
  select v_claim.id,v_claim.referrer_id,p_user_id,kind,100,p_entitlement_id
  from (values ('paid_upgrade'), ('invitee_paid')) as rewards(kind)
  where (kind='paid_upgrade' and v_claim.referrer_id is not null)
     or (kind='invitee_paid' and exists(select 1 from public.movo_referral_points_ledger
          where claim_id=v_claim.id and event_kind='invitee_signup'))
  on conflict(claim_id,event_kind) do nothing;
end $$;

-- Replaced, not overloaded: a proof without a device must not be accepted.
drop function public.movo_record_native_referral(uuid,uuid,text,text,text);
create function public.movo_record_native_referral(p_user_id uuid,p_challenge_id uuid,p_hash text,p_platform text,p_native_key_hash text,p_device_hash text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare v_claim public.movo_referral_claims; v_hold boolean := false; v_repeat boolean; v_paid uuid; v_owner uuid;
begin
  if auth.jwt()->>'role' is distinct from 'service_role' then raise exception 'service_role_required' using errcode='42501'; end if;
  if p_platform is null or p_platform not in ('ios','android') or p_native_key_hash is null or p_native_key_hash !~ '^[0-9a-f]{64}$'
    or p_device_hash is null or p_device_hash !~ '^[0-9a-f]{64}$' then raise exception 'invalid_native_proof'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('movo-native:'||p_user_id::text,0));
  update public.movo_referral_challenges set used_at=now()
  where id=p_challenge_id and referred_id=p_user_id and challenge_hash=p_hash and used_at is null and expires_at>now();
  if not found then raise exception 'invalid_or_replayed_challenge'; end if;
  select * into v_claim from public.movo_referral_claims where referred_id=p_user_id for update;
  if v_claim.id is null or v_claim.native_verified_at is not null then raise exception 'already_verified_or_not_referred'; end if;
  if not public.movo_referral_verified_account(p_user_id) then raise exception 'verified_account_required'; end if;
  for v_owner in select x from unnest(array[p_user_id, v_claim.referrer_id]) x where x is not null order by x loop
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('movo-points-owner:'||v_owner::text,0));
  end loop;
  -- The first verified signup uses up the device, even when it is held for review. The unique key also settles two
  -- accounts finishing on one device at the same moment.
  insert into public.movo_referral_devices(device_hash,platform) values (p_device_hash,p_platform) on conflict (device_hash) do nothing;
  v_repeat := not found;
  if v_claim.referrer_id is not null and not v_repeat then
    v_hold := (select count(*) from public.movo_referral_points_ledger where referrer_id=v_claim.referrer_id
      and event_kind='native_signup' and created_at>now()-interval '24 hours')>=10;
  end if;
  update public.movo_referral_claims set native_verified_at=now(),platform=p_platform,native_key_hash=p_native_key_hash,
    review_required=v_hold,device_already_used=v_repeat where id=v_claim.id;
  if not v_hold and not v_repeat then
    insert into public.movo_referral_points_ledger(claim_id,referrer_id,referred_id,event_kind,points)
    select v_claim.id,v_claim.referrer_id,p_user_id, kind, value from
      (values ('native_signup', 5), ('invitee_signup', 20)) as rewards(kind, value)
      where kind = 'invitee_signup' or v_claim.referrer_id is not null;
    -- If the store webhook already arrived, post the payment award in this same transaction.
    select id into v_paid from public.movo_store_entitlements
      where user_id=p_user_id and environment='production' and paid_verified
        and status in ('active','canceled','grace_period') and expires_at>now()
      order by purchased_at asc nulls last, verified_at asc, id limit 1;
    if v_paid is not null then perform public.movo_award_referral_upgrade(v_paid,p_user_id); end if;
  end if;
  return jsonb_build_object('awarded',not v_hold and not v_repeat,'pendingReview',v_hold,'deviceUsed',v_repeat);
end $$;
revoke all on function public.movo_record_native_referral(uuid,uuid,text,text,text,text) from public, anon, authenticated;
grant execute on function public.movo_record_native_referral(uuid,uuid,text,text,text,text) to service_role;

commit;
