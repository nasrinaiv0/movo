-- Isolated, synthetic two-owner upgrade. The CI harness supplies the provider schema.
begin;
set local request.jwt.claims = '{"role":"service_role"}';
insert into auth.users(id,email,email_confirmed_at) values
 ('e1200000-0000-4000-8000-000000000001','alpha@example.invalid',now()),
 ('e1200000-0000-4000-8000-000000000002','beta@example.invalid',now());
insert into auth.sessions (id,user_id,user_agent,not_after) values
 ('e1200000-0000-4000-8000-000000000011','e1200000-0000-4000-8000-000000000001','Example iPhone private-browser-name',null),
 ('e1200000-0000-4000-8000-000000000012','e1200000-0000-4000-8000-000000000001','Synthetic Android',now()+interval '2 days'),
 ('e1200000-0000-4000-8000-000000000013','e1200000-0000-4000-8000-000000000001','expired',now()-interval '1 day'),
 ('e1200000-0000-4000-8000-000000000014','e1200000-0000-4000-8000-000000000002','Other',null);
insert into auth.refresh_tokens(session_id) select id from auth.sessions where id::text like 'e1200000-%';
insert into auth.refresh_tokens(session_id) values ('e1200000-0000-4000-8000-000000000012');
insert into public.movo_manual_plan_grants(user_id,tier,expires_at,reason)
 select id,'pro',now()+interval '1 day','isolated session test' from auth.users
 where id in ('e1200000-0000-4000-8000-000000000001','e1200000-0000-4000-8000-000000000002');
insert into public.financial_accounts(id,user_id,name,account_type,opening_balance) values
 ('e1200000-0000-4000-8000-000000000021','e1200000-0000-4000-8000-000000000001','Fictional A','cash',429.35),
 ('e1200000-0000-4000-8000-000000000022','e1200000-0000-4000-8000-000000000002','Fictional B','cash',82);
insert into public.movo_automation_tokens(token_hash,user_id,session_handle) values
 (repeat('b',64),'e1200000-0000-4000-8000-000000000001',
  movo_session_guard.handle('e1200000-0000-4000-8000-000000000001','e1200000-0000-4000-8000-000000000012'));
do $$
begin
  if not public.movo_automation_session_active(repeat('b',64))
    or has_function_privilege('authenticated','public.movo_automation_session_active(text)','execute') then
    raise exception 'linked device check';
  end if;
  if has_function_privilege('anon','public.movo_device_sessions()','execute')
    or has_function_privilege('service_role','public.movo_revoke_device(text)','execute')
    or has_schema_privilege('authenticated','movo_session_guard','usage')
    or has_table_privilege('authenticated','public.movo_workspace_changes','update')
    or has_table_privilege('authenticated','movo_session_guard.deletions','select')
    or has_table_privilege('authenticated','auth.sessions','select')
  then raise exception 'private data privilege'; end if;
  if not exists(select 1 from pg_db_role_setting s where s.setrole='authenticator'::regrole::oid
    and s.setdatabase=(select oid from pg_database where datname=current_database())
    and 'pgrst.db_pre_request=public.movo_check_session'=any(s.setconfig)) then raise exception 'no request hook'; end if;
  perform set_config('test.other',movo_session_guard.handle('e1200000-0000-4000-8000-000000000002',
      'e1200000-0000-4000-8000-000000000014'),true);
end $$;

set local request.jwt.claims = '{"role":"anon"}';
set local role anon;
select public.movo_check_session();
set local role authenticated;
set local request.jwt.claim.sub = 'e1200000-0000-4000-8000-000000000001';
set local request.jwt.claims = '{"role":"authenticated","session_id":"e1200000-0000-4000-8000-000000000011"}';
select public.movo_check_session();
-- Two clients use the same ancestor. Replay must keep the acknowledgement,
-- no second row, no extra change notification and no lost update.
do $$
declare wallet uuid:='e1200000-0000-4000-8000-000000000021'; tx uuid:=gen_random_uuid();
 op uuid:=gen_random_uuid(); initial jsonb; v jsonb; edited jsonb; rev timestamptz;
 body jsonb:=jsonb_build_object('account_id',wallet,'transaction_type','income','amount',80,
   'merchant','Fictional income','currency','PHP','occurred_at',now());
begin
 initial:=public.apply_movo_sync_operation(op,'transactions','create',tx,body,null,0);
 v:=public.movo_sync_pulse();
 if public.apply_movo_sync_operation(op,'transactions','create',tx,body,null,0) is distinct from initial
    or public.movo_sync_pulse() is distinct from v or (select count(*) from public.transactions where id=tx)<>1
    then raise exception 'duplicate sync'; end if;
 rev:=(initial->'record'->>'updated_at')::timestamptz;
 perform set_config('request.jwt.claims','{"role":"authenticated","session_id":"e1200000-0000-4000-8000-000000000012"}',true);
 perform public.movo_check_session();
 edited:=public.apply_movo_sync_operation(gen_random_uuid(),'transactions','update',tx,'{"amount":72.5}',rev,1);
 perform set_config('request.jwt.claims','{"role":"authenticated","session_id":"e1200000-0000-4000-8000-000000000011"}',true);
 perform public.movo_check_session();
 begin
  perform public.apply_movo_sync_operation(gen_random_uuid(),'transactions','update',tx,'{"amount":69}',rev,1);
  raise exception 'second writer replaced a newer revision';
 exception when serialization_failure then null; end;
 if (select amount from public.transactions where id=tx) is distinct from 72.5
   or public.movo_sync_pulse()->>'version'=v->>'version' then raise exception 'update not visible to first client'; end if;
 rev:=(edited->'record'->>'updated_at')::timestamptz;
 perform public.apply_movo_sync_operation(gen_random_uuid(),'transactions','delete',tx,null,rev,2);
 if not public.movo_confirm_deletions('transactions',array[tx]) then raise exception 'missing transaction proof'; end if;
end $$;
do $$
declare listing jsonb:=public.movo_device_sessions(); pulse jsonb:=public.movo_sync_pulse();
  me text:=listing#>>'{devices,0,id}'; other text:=listing#>>'{devices,1,id}'; rejected text;
begin
  if jsonb_array_length(listing->'devices')<>2 or listing#>>'{devices,0,type}'<>'iphone'
    or listing#>>'{devices,0,current}'<>'true' or listing#>>'{devices,1,current}'<>'false'
    or me is distinct from (pulse->>'session') or pulse->>'version' is null or (pulse->>'owner')<>auth.uid()::text
    or listing::text like '%private-browser-name%' or listing::text like '%000000000011%'
    or (select count(*) from public.movo_workspace_changes)<>1
    or (select count(*) from public.financial_accounts)<>1
  then raise exception 'owner or privacy boundary'; end if;
  foreach rejected in array array[me,current_setting('test.other'),'invalid',null] loop
    begin
      perform public.movo_revoke_device(rejected);
      raise exception 'wrong device was signed out';
    exception when sqlstate '22023' then null; end;
  end loop;
  if not (public.movo_revoke_device(other)->>'removed')::boolean then raise exception 'device not removed'; end if;
  begin
    perform public.movo_revoke_device(other);
    raise exception 'repeated removal returned success';
  exception when sqlstate '22023' then null; end;
  perform public.movo_check_session();
  if jsonb_array_length(public.movo_device_sessions()->'devices')<>1 or public.movo_sync_pulse() is distinct from pulse
    then raise exception 'current session lost or records changed'; end if;
  perform set_config('test.version',pulse->>'version',true);
end $$;
reset role;
do $$ begin
  if public.movo_automation_session_active(repeat('b',64)) then raise exception 'revoked automation'; end if;
  begin
    insert into public.movo_automation_events(token_hash,request_id,user_id)
      values(repeat('b',64),repeat('a',64),'e1200000-0000-4000-8000-000000000001');
    raise exception 'linked key created a log after revocation';
  exception when sqlstate '28000' then null; end;
  if (select count(*) from auth.refresh_tokens where session_id::text like 'e1200000-%')<>3 or
    exists (select 1 from auth.refresh_tokens where session_id='e1200000-0000-4000-8000-000000000012')
    then raise exception 'provider refresh isolation'; end if;
end $$;
update public.financial_accounts set name='Fictional updated' where id='e1200000-0000-4000-8000-000000000021';
set local role authenticated;
do $$ begin
  if public.movo_sync_pulse()->>'version'=current_setting('test.version') then raise exception 'update lost'; end if;
  if public.movo_confirm_deletions('financial_accounts',array['e1200000-0000-4000-8000-000000000021'::uuid])
    then raise exception 'false deletion'; end if;
end $$;
reset role;
delete from public.financial_accounts where id='e1200000-0000-4000-8000-000000000021';
set local role authenticated;
do $$ declare ids uuid[]:=array['e1200000-0000-4000-8000-000000000021'::uuid];
begin
  if not public.movo_confirm_deletions('financial_accounts',ids)
    or public.movo_confirm_deletions('transactions',ids)
    or public.movo_confirm_deletions('financial_accounts',ids||array['e1200000-0000-4000-8000-000000000022'::uuid])
    or public.movo_confirm_deletions('financial_accounts','{}'::uuid[]) then raise exception 'bad tombstone'; end if;
end $$;
reset role;
insert into public.financial_accounts(id,user_id,name,account_type,opening_balance)
  values ('e1200000-0000-4000-8000-000000000021','e1200000-0000-4000-8000-000000000001','Restored','cash',429.35);
set local role authenticated;
do $$ declare sid text;
begin
  if public.movo_confirm_deletions('financial_accounts',array['e1200000-0000-4000-8000-000000000021'::uuid])
    then raise exception 'stale deletion'; end if;
  -- A still cryptographically valid JWT from a revoked, expired, missing or unrelated session cannot read.
  foreach sid in array array['e1200000-0000-4000-8000-000000000012','e1200000-0000-4000-8000-000000000013',
    'e1200000-0000-4000-8000-000000000014',null,''] loop
    perform set_config('request.jwt.claims',jsonb_build_object('role','authenticated','session_id',sid)::text,true);
    begin perform public.movo_check_session(); raise exception 'allowed revoked RPC'; exception when sqlstate 'PT401' then null; end;
    begin perform public.movo_device_sessions(); raise exception 'allowed revoked listing'; exception when sqlstate 'PT401' then null; end;
    begin perform public.movo_sync_pulse(); raise exception 'allowed revoked pulse'; exception when sqlstate 'PT401' then null; end;
    begin perform public.movo_revoke_device(repeat('f',64)); raise exception 'allowed revoked logout'; exception when sqlstate 'PT401' then null; end;
    if exists(select from public.financial_accounts) or exists(select from public.movo_workspace_changes)
      then raise exception 'revoked session saw records'; end if;
  end loop;
end $$;
set local request.jwt.claim.sub = 'e1200000-0000-4000-8000-000000000002';
set local request.jwt.claims = '{"role":"authenticated","session_id":"e1200000-0000-4000-8000-000000000014"}';
select public.movo_check_session();
do $$ begin
  if (select count(*) from public.financial_accounts where opening_balance=82)<>1
    or jsonb_array_length(public.movo_device_sessions()->'devices')<>1 then raise exception 'other owner lost access'; end if;
end $$;
rollback;
