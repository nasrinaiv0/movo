-- Disposable synthetic accounts only. Requires rewards-code and withdrawal migrations.
reset role;
insert into auth.users(id,email_confirmed_at,created_at) values
 ('00000000-0000-0000-0000-000000000701',now(),now()),
 ('00000000-0000-0000-0000-000000000702',now(),now());
insert into public.movo_reward_codes(code_hash,points,max_claims) values
 (repeat('d',64),750,2),(repeat('e',64),750,2);
insert into public.movo_withdrawal_eligibility(user_id,country,verified_by,expires_at)
 values ('00000000-0000-0000-0000-000000000701','PH','00000000-0000-0000-0000-000000000702',now()+interval '1 day');
set role service_role;
select set_config('request.jwt.claim.role','service_role',false);
do $$
declare uid constant uuid:='00000000-0000-0000-0000-000000000701';
 owner_id constant uuid:='00000000-0000-0000-0000-000000000702';
 rid constant uuid:='00000000-0000-4000-8000-000000000701';
 rid2 constant uuid:='00000000-0000-4000-8000-000000000702';
 result jsonb;
begin
 if public.movo_withdrawal_eligible(owner_id) or not public.movo_withdrawal_eligible(uid) then raise exception 'region eligibility incorrect'; end if;
 begin
   perform public.movo_request_referral_withdrawal(owner_id,rid,1000,repeat('x',80),repeat('f',64));
   raise exception 'unapproved region accepted';
 exception when others then if sqlerrm<>'withdrawal_region_ineligible' then raise; end if; end;
 result:=public.movo_claim_reward_code(uid,repeat('d',64));
 if result->>'pointsAdded'<>'750' or not public.movo_referral_code_used(uid) then raise exception 'first referral code not credited'; end if;
 result:=public.movo_claim_reward_code(uid,repeat('d',64));
 if result->>'alreadyClaimed'<>'true' or result->>'pointsAdded'<>'0' then raise exception 'code replay credited'; end if;
 result:=public.movo_claim_reward_code(uid,repeat('e',64));
 if result->>'error'<>'referral_code_already_used' then raise exception 'second referral code accepted'; end if;
 if public.movo_referral_points_balance(uid)<>750 then raise exception 'second code changed balance'; end if;
 -- Privileged synthetic historical award for the withdrawal accounting scenarios.
 -- Represents preserved pre-upgrade earnings; not a second public claim.
 insert into public.movo_reward_code_claims(code_id,user_id,points)
 select id,uid,750 from public.movo_reward_codes where code_hash=repeat('e',64);
 result:=public.movo_request_referral_withdrawal(uid,rid,1000,repeat('x',80),repeat('f',64));
 begin
   insert into public.movo_account_erasure_requests(user_id) values(uid);
   raise exception 'erasure allowed with unresolved payment';
 exception when others then if sqlerrm<>'withdrawal_pending' then raise; end if; end;
 if result->>'points'<>'500' or result->>'amountCentavos'<>'10000' then raise exception 'reserve or rate incorrect'; end if;
 result:=public.movo_request_referral_withdrawal(uid,rid,1000,repeat('y',80),repeat('f',64));
 if result->>'points'<>'500' then raise exception 'retry double spent'; end if;
 begin
   perform public.movo_request_referral_withdrawal(uid,rid2,1000,repeat('x',80),repeat('f',64));
   raise exception 'unexpected duplicate';
 exception when others then if sqlerrm<>'withdrawal_pending' then raise; end if; end;
 begin
   perform public.movo_redeem_referral_points(uid,1,'pro_plus',rid2);
   raise exception 'unexpected overspend';
 exception when others then if sqlerrm<>'not_enough_points' then raise; end if; end;
 perform public.movo_transition_referral_withdrawal(rid,owner_id,'reject','pending',null);
 if public.movo_referral_points_balance(uid)<>1500 then raise exception 'reject did not release reserve'; end if;
 perform public.movo_request_referral_withdrawal(uid,rid2,1000,repeat('x',80),repeat('f',64));
 perform public.movo_transition_referral_withdrawal(rid2,owner_id,'approve','pending',null);
 perform public.movo_transition_referral_withdrawal(rid2,owner_id,'begin','approved',null);
 begin
   perform public.movo_transition_referral_withdrawal(rid2,uid,'paid','processing','TEST-123');
   raise exception 'unexpected owner takeover';
 exception when others then if sqlerrm<>'withdrawal_conflict' then raise; end if; end;
 perform public.movo_transition_referral_withdrawal(rid2,owner_id,'paid','processing','TEST-123');
 if public.movo_referral_points_balance(uid)<>500 then raise exception 'paid points restored or double deducted'; end if;
 if exists(select 1 from public.movo_referral_withdrawals where id=rid2 and qr_envelope is not null) then raise exception 'terminal QR retained'; end if;
 insert into public.movo_account_erasure_requests(user_id) values(uid);
 begin
   perform public.movo_request_referral_withdrawal(uid,rid,1000,repeat('x',80),repeat('f',64));
   raise exception 'erasure freeze bypassed';
 exception when others then if sqlerrm<>'account_erasure_pending' then raise; end if; end;
end $$;
reset role;
do $$ begin
 if has_table_privilege('authenticated','public.movo_referral_withdrawals','select,insert,update,delete')
 or has_table_privilege('authenticated','public.movo_withdrawal_eligibility','select,insert,update,delete')
 or has_table_privilege('service_role','public.movo_withdrawal_eligibility','insert,update,delete')
 or has_function_privilege('anon','public.movo_request_referral_withdrawal(uuid,uuid,integer,text,text)','execute')
 or has_table_privilege('service_role','public.movo_referral_withdrawal_events','update,delete')
 then raise exception 'withdrawal privilege regression'; end if;
end $$;

-- Expiry and revocation must deny eligibility even for a verified account.
insert into public.movo_withdrawal_eligibility(user_id,country,verified_by,verified_at,expires_at)
 values ('00000000-0000-0000-0000-000000000702','PH','00000000-0000-0000-0000-000000000702',now()-interval '2 days',now()-interval '1 day');
do $expiry$ begin
 if public.movo_withdrawal_eligible('00000000-0000-0000-0000-000000000702') then raise exception 'expired eligibility accepted'; end if;
end $expiry$;
update public.movo_withdrawal_eligibility set expires_at=now()+interval '1 day',revoked_at=now()
 where user_id='00000000-0000-0000-0000-000000000702';
do $revoked$ begin
 if public.movo_withdrawal_eligible('00000000-0000-0000-0000-000000000702') then raise exception 'revoked eligibility accepted'; end if;
end $revoked$;

-- Auth erasure must remove eligibility and retain de-identified terminal accounting.
delete from auth.users where id='00000000-0000-0000-0000-000000000701';
do $check$ begin
 if exists(select 1 from public.movo_withdrawal_eligibility where user_id='00000000-0000-0000-0000-000000000701') then raise exception 'eligibility survived erasure'; end if;
 if not exists(select 1 from public.movo_referral_withdrawals where id='00000000-0000-4000-8000-000000000702' and user_id is null and state='paid' and qr_envelope is null) then raise exception 'terminal accounting lost'; end if;
end $check$;
