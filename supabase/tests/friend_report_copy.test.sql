-- Disposable PostgreSQL only, after every migration. Synthetic people and messages; everything is rolled back.
-- Two reported texts from one person must outlive Block and Remove by either side, until the case is closed or an account is deleted.
begin;
insert into auth.users(id,email,email_confirmed_at)
  select ('d3490000-0000-4000-8000-0000000000'||n)::uuid,'report-copy-'||n||'@example.test',now()
  from unnest(array['11','12','21','22','31','32','41','42','99']) n;
set local role service_role;
set local request.jwt.claims = '{"role":"service_role"}';
do $$
declare
 moderator constant uuid := 'd3490000-0000-4000-8000-000000000099';
 a uuid; b uuid; conn uuid; first_msg uuid; second_msg uuid; private_msg uuid; first_report uuid; second_report uuid; result jsonb;
begin
 for i in 1..4 loop
  a := ('d3490000-0000-4000-8000-0000000000'||i||'1')::uuid; b := ('d3490000-0000-4000-8000-0000000000'||i||'2')::uuid;
  insert into public.movo_friend_connections(member_low,member_high,name_low,name_high) values(a,b,'A','B') returning id into conn;
  insert into public.movo_friend_messages(connection_id,sender_id,client_id,kind,body) values(conn,b,gen_random_uuid(),'text','First reported '||i) returning id into first_msg;
  insert into public.movo_friend_messages(connection_id,sender_id,client_id,kind,body) values(conn,b,gen_random_uuid(),'text','Second reported '||i) returning id into second_msg;
  insert into public.movo_friend_messages(connection_id,sender_id,client_id,kind,body) values(conn,b,gen_random_uuid(),'text','Never reported '||i) returning id into private_msg;
  first_report := (public.movo_friend_workspace(a,'report_message',jsonb_build_object('connectionId',conn,'messageId',first_msg))->>'reportId')::uuid;
  second_report := (public.movo_friend_workspace(a,'report_message',jsonb_build_object('connectionId',conn,'messageId',second_msg))->>'reportId')::uuid;
  -- 1: the reporter blocks, 2: the reported person blocks, 3: the reporter removes, 4: the reported person removes.
  if i<=2 then result := public.movo_friend_social(case when i=1 then a else b end,'block',jsonb_build_object('connectionId',conn));
  else result := public.movo_friends(case when i=3 then a else b end,'remove',null,null,conn); end if;
  if result ? 'error' or exists(select 1 from public.movo_friend_connections where id=conn)
    or exists(select 1 from public.movo_friend_messages where connection_id=conn) then raise exception 'case %: thread not removed %',i,result; end if;
  if public.movo_friend_moderation_action(moderator,'inspect',first_report)->>'message' is distinct from 'First reported '||i
    or public.movo_friend_moderation_action(moderator,'inspect',second_report)->>'message' is distinct from 'Second reported '||i
    or public.movo_friend_moderation_action(moderator,'inspect',second_report)->>'sentAt' is null then raise exception 'case %: reported text lost',i; end if;
  -- Only what was reported is copied, and neither person can read or decide the case.
  if exists(select 1 from public.movo_friend_reports where message_text like 'Never reported%') then raise exception 'unreported text copied'; end if;
  if public.movo_friend_moderation_action(b,'inspect',first_report)->>'error' is distinct from 'report_unavailable' then raise exception 'reported person read the case'; end if;
  -- Escalating keeps the text; dismissing clears it.
  if public.movo_friend_moderation_action(moderator,'escalated',first_report,'pending')->>'ok' is distinct from 'true'
    or public.movo_friend_moderation_action(moderator,'inspect',first_report)->>'message' is distinct from 'First reported '||i
    or public.movo_friend_moderation_action(moderator,'dismissed',first_report,'escalated')->>'ok' is distinct from 'true' then raise exception 'case %: decisions',i; end if;
  if not exists(select 1 from public.movo_friend_reports where id=first_report and status='dismissed' and message_text is null and message_kind='text') then raise exception 'case %: closing',i; end if;
 end loop;
 -- The server role cannot rewrite what was said.
 begin
  update public.movo_friend_reports set message_text='changed' where id=second_report;
  raise exception 'stored text rewritten';
 exception when insufficient_privilege then null; end;
 -- An open text report without its text is refused.
 begin
  insert into public.movo_friend_reports(reporter,reported,reason,connection_id,message_id,message_kind,message_sent_at)
    values(a,b,'message',gen_random_uuid(),gen_random_uuid(),'text',now());
  raise exception 'report without its text accepted';
 exception when check_violation then null; end;
end $$;
reset role;
-- Deleting either account deletes the open report and its copy.
delete from auth.users where id='d3490000-0000-4000-8000-000000000011';
delete from auth.users where id='d3490000-0000-4000-8000-000000000022';
do $$ begin
 if exists(select 1 from public.movo_friend_reports where message_text in ('Second reported 1','Second reported 2')) then raise exception 'account deletion kept the copy'; end if;
 if (select count(*) from public.movo_friend_reports where message_text in ('Second reported 3','Second reported 4'))<>2 then raise exception 'unrelated cases lost'; end if;
end $$;
rollback;
