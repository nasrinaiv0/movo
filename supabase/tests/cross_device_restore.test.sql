-- Fictional sessions only. Simulate phone -> tablet -> new session. Roll back
-- all example rows, including the plan grant and synthetic provider sessions.
begin;
set local request.jwt.claims = '{"role":"service_role"}';
insert into auth.users(id,email,email_confirmed_at) values
 ('e1210000-0000-4000-8000-000000000001','first@example.invalid',now()),
 ('e1210000-0000-4000-8000-000000000002','other@example.invalid',now());
insert into auth.sessions (id,user_id,user_agent,not_after) values
 ('e1210000-0000-4000-8000-000000000011','e1210000-0000-4000-8000-000000000001','Fictional phone',null),
 ('e1210000-0000-4000-8000-000000000012','e1210000-0000-4000-8000-000000000001','Fictional tablet',null),
 ('e1210000-0000-4000-8000-000000000013','e1210000-0000-4000-8000-000000000001','Fictional login',null),
 ('e1210000-0000-4000-8000-000000000014','e1210000-0000-4000-8000-000000000002','Other',null);
insert into public.movo_manual_plan_grants(user_id,tier,expires_at,reason)
 values ('e1210000-0000-4000-8000-000000000001','pro',now()+interval '1 day','two-device regression');
insert into public.financial_accounts(id,user_id,name,account_type,opening_balance)
 values ('e1210000-0000-4000-8000-000000000021','e1210000-0000-4000-8000-000000000001','Fictional wallet','cash',429.35);
set local role authenticated;
set local request.jwt.claim.sub = 'e1210000-0000-4000-8000-000000000001';
set local request.jwt.claims = '{"role":"authenticated","session_id":"e1210000-0000-4000-8000-000000000011"}';
select public.movo_check_session();
do $$
declare owner_id uuid:=auth.uid(); original timestamptz; latest timestamptz;
  pulse jsonb; second jsonb; txn uuid:=gen_random_uuid(); op uuid:=gen_random_uuid();
  body jsonb:=jsonb_build_object('account_id','e1210000-0000-4000-8000-000000000021',
    'transaction_type','income','amount',80,'merchant','Fictional income','currency','PHP','occurred_at',now());
begin
  insert into public.user_preferences(user_id,prefs,stickers,updated_at) values
    (owner_id,'{"theme":"dark","currency":"PHP","plans":[{"id":"sample"}]}',
    '[{"id":"one","src":"data:image/png;base64,AA=="}]','2000-01-01')
    returning updated_at into original;
  if original < transaction_timestamp() then raise exception 'client controlled the initial revision'; end if;
  pulse:=public.movo_sync_pulse();
  perform public.apply_movo_sync_operation(op,'transactions','create',txn,body,null,0);
  perform public.apply_movo_sync_operation(op,'transactions','create',txn,body,null,0);
  perform set_config('request.jwt.claims','{"role":"authenticated","session_id":"e1210000-0000-4000-8000-000000000012"}',true);
  perform public.movo_check_session();
  second:=public.movo_sync_pulse();
  if pulse->>'session'=second->>'session' or pulse->>'version'=second->>'version'
    or (select count(*) from public.transactions where id=txn)<>1 then raise exception 'duplicate or missed ledger change'; end if;
  update public.user_preferences set prefs=prefs||'{"theme":"light"}'::jsonb,updated_at=original
    where user_id=owner_id and updated_at=original returning updated_at into latest;
  if latest is null or latest<=original then raise exception 'a reused device timestamp won the race';end if;
  perform set_config('request.jwt.claims','{"role":"authenticated","session_id":"e1210000-0000-4000-8000-000000000011"}',true);
  update public.user_preferences set prefs='{}',stickers='[]' where user_id=owner_id and updated_at=original;
  if found then raise exception 'stale settings replaced the latest copy';end if;
  perform set_config('request.jwt.claims','{"role":"authenticated","session_id":"e1210000-0000-4000-8000-000000000013"}',true);
  perform public.movo_check_session();
  if not exists(select 1 from public.user_preferences where user_id=owner_id and prefs->>'theme'='light'
    and prefs#>>'{plans,0,id}'='sample' and stickers#>>'{0,id}'='one')
    or (select a.opening_balance+sum(t.amount) from public.financial_accounts a join public.transactions t
        on t.account_id=a.id where t.id=txn group by a.id) is distinct from 509.35
    or public.movo_sync_pulse()->>'version'=second->>'version' then raise exception 'login lost content';end if;
end $$;
set local request.jwt.claim.sub = 'e1210000-0000-4000-8000-000000000002';
set local request.jwt.claims = '{"role":"authenticated","session_id":"e1210000-0000-4000-8000-000000000014"}';
select public.movo_check_session();
do $$ begin
 if exists(select 1 from public.user_preferences) or exists(select 1 from public.transactions)
   or exists(select 1 from public.financial_accounts) then raise exception 'other account saw owner data';end if;
end $$;
rollback;
