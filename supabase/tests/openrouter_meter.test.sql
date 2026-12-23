-- Run only with the disposable local Supabase bootstrap.
begin;
do $$
declare r text;
begin
  foreach r in array array['anon','authenticated'] loop
    if has_table_privilege(r,'public.movo_ai_meter','select, insert, update, delete, truncate') or
       has_function_privilege(r,'public.movo_reserve_ai_request(uuid,text,boolean)','execute') or
       has_function_privilege(r,'public.movo_record_ai_charge(uuid,uuid,bigint)','execute') or
       has_function_privilege(r,'public.movo_ai_meter_summary()','execute') then
      raise exception 'public_ai_meter_access';
    end if;
  end loop;
  if not (select relrowsecurity from pg_class where oid='public.movo_ai_meter'::regclass) then
    raise exception 'rls_required';
  end if;
end $$;
set local request.jwt.claims='{"role":"service_role"}';
insert into auth.users(id,email_confirmed_at) values
('a707ea34-fe2b-45cd-986c-45e428de8882',now()),('23e723b0-c68a-4d02-9a7a-d3fd86dc9742',now());
set local role service_role;
do $$
declare
  a uuid := 'a707ea34-fe2b-45cd-986c-45e428de8882';
  b uuid := '23e723b0-c68a-4d02-9a7a-d3fd86dc9742';
  ticket uuid;
begin
  if public.movo_reserve_ai_request(null,'chat',false) is not null or
     public.movo_reserve_ai_request(a,'unknown',false) is not null then raise exception 'unverified'; end if;
  for i in 1..10 loop
    ticket:=public.movo_reserve_ai_request(a,'chat',false);
    if ticket is null or public.movo_record_ai_charge(b,ticket,1)
       or public.movo_record_ai_charge(a,ticket,-1) then raise exception 'wrong_actor_or_cost'; end if;
    if not public.movo_record_ai_charge(a,ticket,1000) or public.movo_record_ai_charge(a,ticket,0)
      then raise exception 'charge_replay'; end if;
  end loop;
  if public.movo_reserve_ai_request(a,'chat',false) is not null then raise exception 'personal_cap'; end if;
  for i in 1..6 loop
    ticket:=public.movo_reserve_ai_request(a,'transcription',true);
    if ticket is null or not public.movo_record_ai_charge(a,ticket,1000) then raise exception 'extended_cap'; end if;
  end loop;
  if public.movo_reserve_ai_request(a,'chat',true) is not null then raise exception 'extended_cap_missed'; end if;
  if public.movo_reserve_ai_request(b,'receipt',false) is null
    or public.movo_reserve_ai_request(b,'receipt',false) is null
    or public.movo_reserve_ai_request(b,'receipt',false) is not null then raise exception 'shared_cap'; end if;
  if (select sum(booked_microusd) from public.movo_ai_meter_summary())<>256000 then raise exception 'incorrect_sum'; end if;
end $$;
reset role;
delete from auth.users where id='a707ea34-fe2b-45cd-986c-45e428de8882';
do $$begin
  if (select count(*) from public.movo_ai_meter where actor is null)<>16 then raise exception 'erasure'; end if;
end $$;
rollback;
