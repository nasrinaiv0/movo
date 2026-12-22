-- One device earns referral signup points once, whoever signs in on it. Runs in disposable PostgreSQL only.
reset role;
select set_config('request.jwt.claim.role','service_role',false);

insert into auth.users(id,email_confirmed_at,created_at)
  select ('00000000-0000-4000-8000-00000000c10' || n)::uuid, now(), now() from generate_series(1,6) n;

create function pg_temp.join_through(p_referrer uuid, p_user uuid, p_device text) returns jsonb language plpgsql as $$
declare v_code text; v_chal jsonb; v_hash text := encode(sha256(convert_to(gen_random_uuid()::text,'UTF8')),'hex'); v_result jsonb;
begin
  set local role service_role;
  v_code := public.movo_referral_points_status(p_referrer)->>'referralCode';
  v_result := public.movo_claim_referral_code(p_user, v_code);
  if (v_result->>'claimed') is distinct from 'true' then raise exception 'Claim failed: %', v_result; end if;
  v_chal := public.movo_issue_referral_challenge(p_user, v_hash);
  v_result := public.movo_record_native_referral(p_user,(v_chal->>'challengeId')::uuid,v_hash,'android',
    encode(sha256(convert_to(gen_random_uuid()::text,'UTF8')),'hex'), p_device);
  reset role;
  return v_result;
end $$;

do $$
declare
  sharer constant uuid := '00000000-0000-4000-8000-00000000c101';
  first_user constant uuid := '00000000-0000-4000-8000-00000000c102';
  same_phone constant uuid := '00000000-0000-4000-8000-00000000c103';
  other_phone constant uuid := '00000000-0000-4000-8000-00000000c104';
  after_delete constant uuid := '00000000-0000-4000-8000-00000000c105';
  no_device constant uuid := '00000000-0000-4000-8000-00000000c106';
  phone constant text := repeat('1a',32);
  result jsonb; store_id uuid; chal jsonb; code text;
begin
  result := pg_temp.join_through(sharer, first_user, phone);
  if (result->>'awarded') is distinct from 'true' or (result->>'deviceUsed') is distinct from 'false' then raise exception 'First device was refused: %', result; end if;
  if public.movo_referral_points_balance(sharer)<>5 or public.movo_referral_points_balance(first_user)<>20 then raise exception 'First device award is wrong'; end if;

  -- A second account on the same phone: nobody earns, nothing waits for review and nothing is retried.
  result := pg_temp.join_through(sharer, same_phone, phone);
  if (result->>'awarded') is distinct from 'false' or (result->>'deviceUsed') is distinct from 'true'
    or (result->>'pendingReview') is distinct from 'false' then raise exception 'Repeat device was not refused: %', result; end if;
  if public.movo_referral_points_balance(sharer)<>5 or public.movo_referral_points_balance(same_phone)<>0 then raise exception 'Repeat device earned points'; end if;
  result := public.movo_referral_points_status(same_phone);
  if (result->>'pendingNativeProof')::boolean or (result->>'pendingReview')::int<>0 then raise exception 'Repeat device is still pending: %', result; end if;

  -- Paying later on the refused account earns neither side the upgrade points.
  insert into public.movo_store_entitlements(user_id,platform,product_id,tier,store_subscription_key,
    store_transaction_id,original_transaction_id,status,expires_at,environment,paid_verified)
    values(same_phone,'apple','com.nasrinai.movo.pro.monthly','pro','repeat-device','repeat-device-tx','repeat-device','active',
      now()+interval '1 month','production',true) returning id into store_id;
  perform public.movo_award_referral_upgrade(store_id,same_phone);
  if public.movo_referral_points_balance(sharer)<>5 or public.movo_referral_points_balance(same_phone)<>0 then raise exception 'Repeat device earned upgrade points'; end if;

  -- Another phone still counts for the same person sharing.
  result := pg_temp.join_through(sharer, other_phone, repeat('2b',32));
  if (result->>'awarded') is distinct from 'true' or public.movo_referral_points_balance(sharer)<>10 then raise exception 'A different device was refused: %', result; end if;

  -- Deleting the account does not make its phone new again.
  delete from auth.users where id=first_user;
  result := pg_temp.join_through(sharer, after_delete, phone);
  if (result->>'deviceUsed') is distinct from 'true' or public.movo_referral_points_balance(after_delete)<>0 then raise exception 'Deleting an account reset its device: %', result; end if;

  -- A missing or malformed device is refused and leaves the referral waiting.
  code := public.movo_referral_points_status(sharer)->>'referralCode';
  perform public.movo_claim_referral_code(no_device, code);
  chal := public.movo_issue_referral_challenge(no_device, repeat('3c',32));
  begin
    perform public.movo_record_native_referral(no_device,(chal->>'challengeId')::uuid,repeat('3c',32),'ios',repeat('4d',32),null);
    raise exception 'A proof without a device was accepted';
  exception when raise_exception then if sqlerrm<>'invalid_native_proof' then raise; end if; end;
  if not (public.movo_referral_points_status(no_device)->>'pendingNativeProof')::boolean then raise exception 'Refusal used up the referral'; end if;

  if (select count(*) from public.movo_referral_devices where device_hash in (phone,repeat('2b',32)))<>2 then raise exception 'Devices were not recorded once each'; end if;
  if exists(select 1 from information_schema.columns where table_schema='public' and table_name='movo_referral_devices'
    and column_name not in ('device_hash','platform','first_used_at')) then raise exception 'The device list holds more than the device'; end if;
  if exists(select 1 from pg_proc where proname='movo_record_native_referral' and pronargs<>6) then raise exception 'The version without a device is still callable'; end if;
  if has_function_privilege('authenticated','public.movo_record_native_referral(uuid,uuid,text,text,text,text)','execute')
    or has_function_privilege('anon','public.movo_record_native_referral(uuid,uuid,text,text,text,text)','execute')
    or not has_function_privilege('service_role','public.movo_record_native_referral(uuid,uuid,text,text,text,text)','execute')
    or has_table_privilege('authenticated','public.movo_referral_devices','select,insert,update,delete')
    or has_table_privilege('anon','public.movo_referral_devices','select,insert,update,delete')
    or not (select relrowsecurity from pg_class where oid='public.movo_referral_devices'::regclass) then
    raise exception 'Device records are reachable by clients'; end if;
end $$;
