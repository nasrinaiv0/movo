-- Disposable PostgreSQL only, after every migration. Synthetic people and messages; everything is rolled back.
begin;
insert into auth.users(id,email,email_confirmed_at) values
 ('d3480000-0000-4000-8000-000000000001','review-reporter@example.test',now()),
 ('d3480000-0000-4000-8000-000000000002','review-reported@example.test',now()),
 ('d3480000-0000-4000-8000-000000000003','review-moderator@example.test',now()),
 ('d3480000-0000-4000-8000-000000000004','review-unverified@example.test',null);
do $$ begin
 if has_function_privilege('authenticated','public.movo_friend_moderation_action(uuid,text,uuid,text)','EXECUTE')
   or has_function_privilege('anon','public.movo_friend_moderation_action(uuid,text,uuid,text)','EXECUTE')
   or has_table_privilege('authenticated','public.movo_friend_report_access','SELECT')
   or has_table_privilege('anon','public.movo_friend_report_access','SELECT')
   or has_table_privilege('authenticated','public.movo_friend_reports','SELECT')
   or has_table_privilege('service_role','public.movo_friend_report_access','UPDATE')
   or has_table_privilege('service_role','public.movo_friend_report_access','DELETE')
   or has_table_privilege('service_role','public.movo_friend_reports','DELETE')
   or has_column_privilege('service_role','public.movo_friend_reports','reason','UPDATE')
   or has_column_privilege('service_role','public.movo_friend_reports','reported','UPDATE')
   or has_column_privilege('service_role','public.movo_friend_reports','message_text','UPDATE')
   or has_column_privilege('service_role','public.movo_friend_reports','message_kind','UPDATE')
 then raise exception 'friend review privileges too wide'; end if;
 if not (select relrowsecurity from pg_class where oid='public.movo_friend_report_access'::regclass) then raise exception 'access log without row security'; end if;
end $$;
set local role service_role;
set local request.jwt.claims = '{"role":"service_role"}';
do $$
declare
 a constant uuid := 'd3480000-0000-4000-8000-000000000001';
 b constant uuid := 'd3480000-0000-4000-8000-000000000002';
 moderator constant uuid := 'd3480000-0000-4000-8000-000000000003';
 -- Keep the amount digits in a legitimate timestamp to exercise the former false positive.
 card_sent_at constant timestamptz := '2026-12-28T22:43:58.502123Z';
 conn uuid; msg uuid; other_msg uuid; card uuid; report uuid; card_report uuid; person_report uuid; result jsonb; page jsonb;
begin
 perform public.movo_friend_social(a,'set_directory','{"handle":"review_a","discoverable":true}');
 perform public.movo_friend_social(b,'set_directory','{"handle":"review_b","discoverable":true}');
 perform public.movo_friend_social(a,'request','{"handle":"review_b"}');
 perform public.movo_friend_social(b,'accept_request',jsonb_build_object('requestId',public.movo_friend_workspace(a,'outgoing_requests')->'outgoing'->0->>'id'));
 conn := (public.movo_friends(a,'list')->'friends'->0->>'id')::uuid;
 insert into public.movo_friend_messages(connection_id,sender_id,client_id,kind,body) values(conn,b,gen_random_uuid(),'text','Synthetic reported text') returning id into msg;
 insert into public.movo_friend_messages(connection_id,sender_id,client_id,kind,body) values(conn,b,gen_random_uuid(),'text','Synthetic private text') returning id into other_msg;
 insert into public.movo_friend_messages(connection_id,sender_id,client_id,kind,card,created_at)
   values(conn,b,gen_random_uuid(),'transaction','{"amount":123}',card_sent_at) returning id into card;
 report := (public.movo_friend_workspace(a,'report_message',jsonb_build_object('connectionId',conn,'messageId',msg))->>'reportId')::uuid;
 card_report := (public.movo_friend_workspace(a,'report_message',jsonb_build_object('connectionId',conn,'messageId',card))->>'reportId')::uuid;
 perform public.movo_friend_social(a,'report',jsonb_build_object('connectionId',conn));
 select id into person_report from public.movo_friend_reports where reporter=a and reason='summary';
 if report is null or card_report is null or person_report is null then raise exception 'existing reporting broke'; end if;
 if (select status from public.movo_friend_reports where id=report)<>'pending' then raise exception 'new report not pending'; end if;

 -- Nobody who is part of a case, unverified or unknown can use the desk.
 if public.movo_friend_moderation_action(a,'list')->'reports' is distinct from '[]'::jsonb
   or public.movo_friend_moderation_action(b,'list')->'reports' is distinct from '[]'::jsonb then raise exception 'own case listed'; end if;
 if public.movo_friend_moderation_action(a,'inspect',report)->>'error' is distinct from 'report_unavailable'
   or public.movo_friend_moderation_action(b,'inspect',report)->>'error' is distinct from 'report_unavailable'
   or public.movo_friend_moderation_action(b,'dismissed',report,'pending')->>'error' is distinct from 'report_unavailable' then raise exception 'own case reviewed'; end if;
 if public.movo_friend_moderation_action('d3480000-0000-4000-8000-000000000004','list')->>'error' is distinct from 'moderator_unavailable'
   or public.movo_friend_moderation_action(gen_random_uuid(),'list')->>'error' is distinct from 'moderator_unavailable'
   or public.movo_friend_moderation_action(null,'list')->>'error' is distinct from 'moderator_unavailable' then raise exception 'unverified moderator'; end if;

 result := public.movo_friend_moderation_action(moderator,'list');
 if jsonb_array_length(result->'reports')<>3 or result::text like '%Synthetic%' or result::text like '%'||a::text||'%' then raise exception 'queue shows message or reporter %',result; end if;
 result := public.movo_friend_moderation_action(moderator,'inspect',report);
 if result->>'message' is distinct from 'Synthetic reported text' or result->>'reported' is distinct from b::text or result::text like '%private%' or result ? 'reporter' then raise exception 'inspect %',result; end if;
 result := public.movo_friend_moderation_action(moderator,'inspect',card_report);
 -- Compare the complete payload. IDs and timestamps can contain 123, and even
 -- a different amount or an unexpected nested card must fail this check.
 if result is distinct from jsonb_build_object(
   'id',card_report,'reason','message','status','pending','reported',b,
   'messageKind','transaction','message',null,'sentAt',card_sent_at
 ) then raise exception 'unexpected transaction report response %',result; end if;
 result := public.movo_friend_moderation_action(moderator,'inspect',person_report);
 if result->>'reason' is distinct from 'summary' or result->>'messageKind' is not null then raise exception 'person report %',result; end if;

 -- Decisions follow the state the reviewer saw, once.
 if public.movo_friend_moderation_action(moderator,'reviewed',report,null)->>'error' is distinct from 'report_changed'
   or public.movo_friend_moderation_action(moderator,'reviewed',report,'escalated')->>'error' is distinct from 'report_changed'
   or public.movo_friend_moderation_action(moderator,'delete',report,'pending')->>'error' is distinct from 'invalid_action'
   or public.movo_friend_moderation_action(moderator,null,report,'pending')->>'error' is distinct from 'invalid_action' then raise exception 'loose decision'; end if;
 if public.movo_friend_moderation_action(moderator,'escalated',report,'pending')->>'ok' is distinct from 'true'
   or public.movo_friend_moderation_action(moderator,'reviewed',report,'escalated')->>'ok' is distinct from 'true'
   or public.movo_friend_moderation_action(moderator,'dismissed',report,'escalated')->>'error' is distinct from 'report_changed'
   or public.movo_friend_moderation_action(moderator,'inspect',report)->>'error' is distinct from 'report_unavailable' then raise exception 'decision order'; end if;
 if not exists(select 1 from public.movo_friend_reports where id=report and status='reviewed' and reviewed_by=moderator and reviewed_at is not null) then raise exception 'decision not stored'; end if;
 -- Closing the case removes the copy, for good.
 if exists(select 1 from public.movo_friend_reports where id=report and message_text is not null) then raise exception 'closed case kept the text'; end if;
 -- A missing row or any additional stored payload is also a regression.
 if (select to_jsonb(r) from public.movo_friend_reports r where id=card_report)
   is distinct from jsonb_build_object(
     'id',card_report,'reporter',a,'reported',b,'reason','message','created_at',now(),
     'connection_id',conn,'message_id',card,'status','pending','reviewed_at',null,'reviewed_by',null,
     'message_kind','transaction','message_text',null,'message_sent_at',card_sent_at
   ) then raise exception 'unexpected stored transaction report'; end if;
 if (select string_agg(action,',' order by action) from public.movo_friend_report_access where report_id=report) is distinct from 'escalated,inspect,reviewed' then raise exception 'access log incomplete'; end if;

 -- Pages: 51 more reports with one timestamp, no repeats.
 insert into public.movo_friend_messages(id,connection_id,sender_id,client_id,kind,body)
   select gen_random_uuid(),conn,b,gen_random_uuid(),'text','Synthetic page' from generate_series(1,51);
 insert into public.movo_friend_reports(reporter,reported,reason,connection_id,message_id,created_at,message_kind,message_text,message_sent_at)
   select a,b,'message',conn,id,'2026-01-01T00:00:00Z','text',body,created_at from public.movo_friend_messages where body='Synthetic page';
 result := public.movo_friend_moderation_action(moderator,'list');
 page := public.movo_friend_moderation_action(moderator,'list',(result->>'nextCursor')::uuid);
 if jsonb_array_length(result->'reports')<>50 or jsonb_array_length(page->'reports')<>3 or page->>'nextCursor' is not null
   or exists(select 1 from jsonb_array_elements(result->'reports') x join jsonb_array_elements(page->'reports') y on x->>'id'=y->>'id') then raise exception 'pages'; end if;
 if public.movo_friend_moderation_action(moderator,'list',gen_random_uuid())->>'error' is distinct from 'cursor_unavailable' then raise exception 'unknown cursor'; end if;
end $$;
-- The database role and the signed role must agree.
set local request.jwt.claims = '{"role":"authenticated"}';
do $$ begin
 begin
  perform public.movo_friend_moderation_action('d3480000-0000-4000-8000-000000000003','list');
  raise exception 'mismatched role accepted';
 exception when insufficient_privilege then null; end;
end $$;
set local request.jwt.claims = '{"role":"service_role"}';
-- An account being deleted leaves the desk at once, and its reports go with it.
insert into public.movo_account_erasure_requests(user_id) values('d3480000-0000-4000-8000-000000000001');
do $$ begin
 if public.movo_friend_moderation_action('d3480000-0000-4000-8000-000000000003','list')->'reports' is distinct from '[]'::jsonb then raise exception 'deleting account still listed'; end if;
end $$;
reset role;
delete from auth.users where id='d3480000-0000-4000-8000-000000000003';
do $$ begin
 if not exists(select 1 from public.movo_friend_reports where status='reviewed' and reviewed_by is null)
   or exists(select 1 from public.movo_friend_report_access where actor_id is not null) then raise exception 'reviewer deletion'; end if;
end $$;
delete from auth.users where id='d3480000-0000-4000-8000-000000000001';
do $$ begin
 if exists(select 1 from public.movo_friend_reports where reported='d3480000-0000-4000-8000-000000000002')
   or exists(select 1 from public.movo_friend_report_access) then raise exception 'reporter deletion left a case'; end if;
end $$;
rollback;
