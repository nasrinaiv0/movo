-- Fictional fixtures kept separate from signup and store attribution tests.
reset role;
insert into auth.users(id, email_confirmed_at, created_at) values
  ('00000000-0000-0000-0000-000000000601', now(), now() - interval '2 years'),
  ('00000000-0000-0000-0000-000000000602', now(), now()),
  ('00000000-0000-0000-0000-000000000603', null, now());

insert into public.movo_reward_codes(code_hash, points, max_claims, expires_at) values
  (repeat('a', 64), 500, 1, null),
  (repeat('b', 64), 10, 5, now() - interval '1 second');

set role service_role;
select set_config('request.jwt.claim.role', 'service_role', false);
do $$
declare
  member constant uuid := '00000000-0000-0000-0000-000000000601';
  other constant uuid := '00000000-0000-0000-0000-000000000602';
  unverified constant uuid := '00000000-0000-0000-0000-000000000603';
  result jsonb;
begin
  result := public.movo_claim_reward_code(member, repeat('a', 64));
  if result <> '{"alreadyClaimed":false,"pointsAdded":500,"points":500}'::jsonb then
    raise exception 'Rewards code was not credited: %', result;
  end if;
  result := public.movo_redeem_referral_points(member, 1, 'pro', '00000000-0000-4000-8000-000000000601');
  if result->>'points' is distinct from '0' then raise exception 'Code points cannot be spent in the shared ledger'; end if;

  result := public.movo_claim_reward_code(member, repeat('a', 64));
  if result <> '{"alreadyClaimed":true,"pointsAdded":0,"points":0}'::jsonb then
    raise exception 'Retried claim changed the points balance: %', result;
  end if;
  if (select claims_count from public.movo_reward_codes where code_hash = repeat('a',64)) <> 1 then
    raise exception 'Replay consumed a campaign slot';
  end if;

  if public.movo_claim_reward_code(other, repeat('a', 64))->>'error' is distinct from 'invalid_reward_code'
      or public.movo_claim_reward_code(other, repeat('b', 64))->>'error' is distinct from 'invalid_reward_code'
      or public.movo_claim_reward_code(unverified, repeat('a', 64))->>'error' is distinct from 'verified_account_required' then
    raise exception 'Cap, expiry or verification check failed';
  end if;

  for attempt in 1..8 loop
    if public.movo_claim_reward_code(other, repeat('c', 64))->>'error' is distinct from 'invalid_reward_code' then
      raise exception 'Unknown code or rate limit response was incorrect';
    end if;
  end loop;
  if public.movo_claim_reward_code(other, repeat('c', 64))->>'error' is distinct from 'too_many_attempts' then
    raise exception 'Account rate limit did not activate';
  end if;
end $$;

reset role;
do $$
begin
  if has_function_privilege('authenticated', 'public.movo_claim_reward_code(uuid,text)', 'execute')
    or has_function_privilege('anon', 'public.movo_claim_reward_code(uuid,text)', 'execute')
    or has_table_privilege('authenticated', 'public.movo_reward_code_claims', 'select,insert,update,delete')
    or has_table_privilege('anon', 'public.movo_reward_codes', 'select,insert,update,delete')
    or has_table_privilege('service_role', 'public.movo_reward_code_claims', 'update,delete') then
    raise exception 'Reward code permissions are broader than intended';
  end if;
end $$;

delete from auth.users where id = '00000000-0000-0000-0000-000000000601';
do $$
begin
  if exists(select 1 from public.movo_reward_code_claims where user_id = '00000000-0000-0000-0000-000000000601')
    or exists(select 1 from public.movo_reward_code_rate_limits where user_id = '00000000-0000-0000-0000-000000000601')
    or (select claims_count from public.movo_reward_codes where code_hash = repeat('a',64)) <> 1 then
    raise exception 'Account deletion did not clear personal records while preserving the campaign budget';
  end if;
end $$;
