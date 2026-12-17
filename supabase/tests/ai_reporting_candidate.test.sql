-- Disposable PostgreSQL only, after applying the committed reporting migration.
begin;
set local request.jwt.claims = '{"role":"service_role"}';
insert into auth.users(id,email_confirmed_at) values
('a3480000-0000-4000-8000-000000000001',now()),('a3480000-0000-4000-8000-000000000002',now());
insert into public.movo_ai_conversations(id,user_id,title) values
('b3480000-0000-4000-8000-000000000001','a3480000-0000-4000-8000-000000000001','Synthetic'),
('b3480000-0000-4000-8000-000000000002','a3480000-0000-4000-8000-000000000002','Synthetic');
set local role service_role;
insert into public.movo_ai_messages(id,conversation_id,user_id,role,content,server_generated) values
('c3480000-0000-4000-8000-000000000001','b3480000-0000-4000-8000-000000000001','a3480000-0000-4000-8000-000000000001','assistant','Fictional',true),
('c3480000-0000-4000-8000-000000000002','b3480000-0000-4000-8000-000000000002','a3480000-0000-4000-8000-000000000002','assistant','Fictional',true),
('c3480000-0000-4000-8000-000000000003','b3480000-0000-4000-8000-000000000001','a3480000-0000-4000-8000-000000000001','user','Fictional',false);
reset role;
insert into public.movo_manual_plan_grants(user_id,tier,expires_at,reason) values ('a3480000-0000-4000-8000-000000000001','pro',now()+interval '1 day','isolated report provenance');
do $$ begin
 if has_function_privilege('authenticated','public.movo_report_ai_message(uuid,uuid,text)','EXECUTE') or has_function_privilege('anon','public.movo_report_ai_message(uuid,uuid,text)','EXECUTE') or has_table_privilege('authenticated','public.movo_ai_reports','SELECT') or has_table_privilege('anon','public.movo_ai_report_rate','SELECT') then raise exception 'client report privileges'; end if;
end $$;
set local role authenticated;
set local request.jwt.claims = '{"role":"authenticated"}';
set local request.jwt.claim.sub = 'a3480000-0000-4000-8000-000000000001';
do $$ begin
  begin
    insert into public.movo_ai_messages(conversation_id,user_id,role,content,server_generated)
      values('b3480000-0000-4000-8000-000000000001','a3480000-0000-4000-8000-000000000001','assistant','Forged',true);
    raise exception 'forged provenance accepted';
  exception when insufficient_privilege then null; end;
end $$;
insert into public.movo_ai_messages(id,conversation_id,user_id,role,content)
values('c3480000-0000-4000-8000-000000000004','b3480000-0000-4000-8000-000000000001','a3480000-0000-4000-8000-000000000001','assistant','Legacy');
reset role;
set local request.jwt.claims = '{"role":"service_role"}';
set local role service_role;
do $$ declare t jsonb; begin
  t:=public.movo_save_reportable_ai_turn('a3480000-0000-4000-8000-000000000001','b3480000-0000-4000-8000-000000000001','Fictional question','Fictional answer');
  if t->'messages'->1->>'server_generated' is distinct from 'true' then raise exception 'verified turn failed %',t; end if;
end $$;
do $$ declare r jsonb; r2 jsonb; begin
 r:=public.movo_report_ai_message('a3480000-0000-4000-8000-000000000001','c3480000-0000-4000-8000-000000000001','privacy');
 r2:=public.movo_report_ai_message('a3480000-0000-4000-8000-000000000001','c3480000-0000-4000-8000-000000000001','harmful');
 if r->>'ok' is distinct from 'true' or r is distinct from r2 then raise exception 'report idempotency %',r; end if;
 if public.movo_report_ai_message('a3480000-0000-4000-8000-000000000001','c3480000-0000-4000-8000-000000000002','privacy')->>'error' is distinct from 'message_unavailable' then raise exception 'cross owner report'; end if;
 if public.movo_report_ai_message('a3480000-0000-4000-8000-000000000001','c3480000-0000-4000-8000-000000000003','privacy')->>'error' is distinct from 'message_unavailable' then raise exception 'user message report'; end if;
 if public.movo_report_ai_message('a3480000-0000-4000-8000-000000000001','c3480000-0000-4000-8000-000000000004','privacy')->>'error' is distinct from 'message_unavailable' then raise exception 'legacy provenance report'; end if;
 if public.movo_ai_moderation_action('a3480000-0000-4000-8000-000000000001','inspect',(r->>'reportId')::uuid,null)->>'error' is distinct from 'report_unavailable' then raise exception 'self review allowed'; end if;
 if public.movo_ai_moderation_action('a3480000-0000-4000-8000-000000000002','inspect',(r->>'reportId')::uuid,null)->>'response' is distinct from 'Fictional' then raise exception 'moderation inspect failed'; end if;
 if public.movo_ai_moderation_action('a3480000-0000-4000-8000-000000000002','reviewed',(r->>'reportId')::uuid,'pending')->>'ok' is distinct from 'true' then raise exception 'moderation review failed'; end if;
 if public.movo_ai_moderation_action('a3480000-0000-4000-8000-000000000002','dismissed',(r->>'reportId')::uuid,'pending')->>'error' is distinct from 'report_changed' then raise exception 'stale review accepted'; end if;
 if public.movo_ai_moderation_action('a3480000-0000-4000-8000-000000000002','inspect',(r->>'reportId')::uuid,null)->>'error' is distinct from 'report_unavailable' then raise exception 'resolved report content exposed'; end if;
 if public.movo_ai_moderation_action('a3480000-0000-4000-8000-000000000002',null,(r->>'reportId')::uuid,null)->>'error' is distinct from 'invalid_action' then raise exception 'missing action accepted'; end if;
end $$;
reset role;
-- Pagination rehearsal: 51 distinct server-provenance messages with same timestamp.
savepoint pagination_fixture;
set local role service_role;
insert into public.movo_ai_messages(id,conversation_id,user_id,role,content,server_generated)
select gen_random_uuid(),'b3480000-0000-4000-8000-000000000001','a3480000-0000-4000-8000-000000000001','assistant','Fictional page',true from generate_series(1,51);
insert into public.movo_ai_reports(user_id,message_id,reason,created_at)
select user_id,id,'privacy','2026-01-01T00:00:00Z' from public.movo_ai_messages where content='Fictional page';
do $$ declare first_page jsonb; second_page jsonb; begin
 first_page:=public.movo_ai_moderation_action('a3480000-0000-4000-8000-000000000002','list',null,null);
 if jsonb_array_length(first_page->'reports')<>50 or first_page->>'nextCursor' is null then raise exception 'first page failed'; end if;
 second_page:=public.movo_ai_moderation_action('a3480000-0000-4000-8000-000000000002','list',(first_page->>'nextCursor')::uuid,null);
 if jsonb_array_length(second_page->'reports')<>1 or second_page->>'nextCursor' is not null then raise exception 'second page failed'; end if;
 if exists(select 1 from jsonb_array_elements(first_page->'reports') p where p->>'id'=second_page->'reports'->0->>'id') then raise exception 'duplicate page'; end if;
 if jsonb_array_length(public.movo_ai_moderation_action('a3480000-0000-4000-8000-000000000001','list',null,null)->'reports')<>0 then raise exception 'self queue visibility'; end if;
end $$;
reset role;
rollback to savepoint pagination_fixture;
-- Overdue escalation is bounded, idempotent and auditable without deleting unresolved reports.
savepoint escalation_fixture;
set local role service_role;
insert into public.movo_ai_messages(id,conversation_id,user_id,role,content,server_generated)
select gen_random_uuid(),'b3480000-0000-4000-8000-000000000001','a3480000-0000-4000-8000-000000000001','assistant','Fictional overdue',true from generate_series(1,2);
insert into public.movo_ai_reports(user_id,message_id,reason,created_at)
select user_id,id,'privacy',now()-interval '4 days' from public.movo_ai_messages where content='Fictional overdue';
do $$ declare outcome jsonb; begin
 outcome:=public.movo_prune_ai_moderation(1);
 if outcome->>'escalations' is distinct from '1' then raise exception 'bounded escalation %',outcome; end if;
 outcome:=public.movo_prune_ai_moderation(1);
 if outcome->>'escalations' is distinct from '1' then raise exception 'second escalation %',outcome; end if;
 outcome:=public.movo_prune_ai_moderation(1);
 if outcome->>'escalations' is distinct from '0' then raise exception 'duplicate escalation %',outcome; end if;
 if (select count(*) from public.movo_ai_reports r join public.movo_ai_messages m on m.id=r.message_id where m.content='Fictional overdue' and r.status='escalated' and r.reviewed_by is null and r.reviewed_at is null)<>2 then raise exception 'unresolved reports lost or falsely reviewed'; end if;
 if (select count(*) from public.movo_ai_moderation_access a join public.movo_ai_reports r on r.id=a.report_id join public.movo_ai_messages m on m.id=r.message_id where m.content='Fictional overdue' and a.action='escalated' and a.actor_id is null)<>2 then raise exception 'escalation audit missing'; end if;
end $$;
reset role;
rollback to savepoint escalation_fixture;
-- Explicit role/claim agreement and account-freeze denial.
savepoint freeze_fixture;
set local role service_role;
set local request.jwt.claims = '{"role":"authenticated"}';
do $freeze$ begin
 begin
   insert into public.movo_ai_messages(conversation_id,user_id,role,content,server_generated)
     values('b3480000-0000-4000-8000-000000000001','a3480000-0000-4000-8000-000000000001','assistant','Mismatched role',true);
   raise exception 'mismatched message writer accepted';
 exception when insufficient_privilege then null; end;
 begin
   perform public.movo_ai_moderation_action('a3480000-0000-4000-8000-000000000002','list',null,null);
   raise exception 'mismatched role accepted';
 exception when insufficient_privilege then null; end;
 begin
   perform public.movo_prune_ai_moderation(1);
   raise exception 'mismatched retention role accepted';
 exception when insufficient_privilege then null; end;
end $freeze$;
set local request.jwt.claims = '{"role":"service_role"}';
insert into public.movo_account_erasure_requests(user_id) values('a3480000-0000-4000-8000-000000000002');
do $freeze$ begin
 if public.movo_ai_moderation_action('a3480000-0000-4000-8000-000000000002','list',null,null)->>'error' is distinct from 'moderator_unavailable' then raise exception 'frozen moderator allowed'; end if;
 if public.movo_report_ai_message('a3480000-0000-4000-8000-000000000002','c3480000-0000-4000-8000-000000000002','privacy')->>'error' is distinct from 'message_unavailable' then raise exception 'frozen reporter allowed'; end if;
end $freeze$;
reset role;
rollback to savepoint freeze_fixture;
-- Bounded retention rehearsal: an old reviewed report and its old audit events
-- can be removed; a pending report and a current rate window must survive.
update public.movo_ai_reports set reviewed_at=now()-interval '91 days' where user_id='a3480000-0000-4000-8000-000000000001';
update public.movo_ai_moderation_access set created_at=now()-interval '31 days';
set local role service_role;
do $$ declare r jsonb; begin
 r:=public.movo_report_ai_message('a3480000-0000-4000-8000-000000000002','c3480000-0000-4000-8000-000000000002','harmful');
 if r->>'ok' is distinct from 'true' then raise exception 'pending report setup'; end if;
 r:=public.movo_prune_ai_moderation(1);
 if r->>'reports' is distinct from '1' or r->>'events' is distinct from '1' or r->>'rates' is distinct from '0' then raise exception 'bounded cleanup %',r; end if;
end $$;
reset role;
do $$ begin
 if not exists(select 1 from public.movo_ai_reports where user_id='a3480000-0000-4000-8000-000000000002' and status='pending') then raise exception 'pending report removed'; end if;
end $$;
-- Re-report after retention: rate debit persists independently of report deletion.
set local role service_role;
do $$ begin
 if public.movo_report_ai_message('a3480000-0000-4000-8000-000000000001','c3480000-0000-4000-8000-000000000001','privacy')->>'ok' is distinct from 'true' then raise exception 'new report failed'; end if;
end $$;
reset role;
delete from public.movo_ai_messages where id='c3480000-0000-4000-8000-000000000001';
do $$ begin
 if exists(select 1 from public.movo_ai_reports where user_id='a3480000-0000-4000-8000-000000000001') or (select hits from public.movo_ai_report_rate where user_id='a3480000-0000-4000-8000-000000000001') is distinct from 2 then raise exception 'message deletion/rate durability'; end if;
end $$;
delete from auth.users where id='a3480000-0000-4000-8000-000000000001';
do $$ begin
 if exists(select 1 from public.movo_ai_report_rate where user_id='a3480000-0000-4000-8000-000000000001') or not exists(select 1 from public.movo_ai_messages where id='c3480000-0000-4000-8000-000000000002') then raise exception 'account cascade/owner isolation'; end if;
end $$;
rollback;
