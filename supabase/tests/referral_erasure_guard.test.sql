-- Run exclusively in a generated disposable database through existing harnesses.
begin;
reset role;
select set_config('request.jwt.claims','{"role":"service_role"}',true);
select set_config('request.jwt.claim.role','service_role',true);
insert into auth.users(id,email_confirmed_at,created_at)
values ('00000000-0000-4000-8000-000000009801',now(),now());
insert into public.movo_reward_codes(code_hash,points,max_claims) values(repeat('a9',32),750,1);
set local role service_role;
select public.movo_claim_reward_code('00000000-0000-4000-8000-000000009801',repeat('a9',32));
do $$ begin
 if public.movo_referral_points_balance('00000000-0000-4000-8000-000000009801')<>750 then
  raise exception 'test fixture has no redeemable balance';
 end if;
end $$;
insert into public.movo_account_erasure_requests(user_id) values ('00000000-0000-4000-8000-000000009801');
do $$ begin
 begin
   perform public.movo_redeem_referral_points('00000000-0000-4000-8000-000000009801',1,'pro_plus','00000000-0000-4000-8000-000000009802');
   raise exception 'redemption permitted during account erasure';
 exception when insufficient_privilege then
   if sqlerrm <> 'account_erasure_pending' then raise; end if;
 end;
 if public.movo_referral_points_balance('00000000-0000-4000-8000-000000009801')<>750
 or exists(select 1 from public.movo_referral_point_redemptions where user_id='00000000-0000-4000-8000-000000009801') then
   raise exception 'erasure-blocked redemption consumed points';
 end if;
end $$;
reset role;
rollback;
