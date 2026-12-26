-- A reported friend message is copied into its report, so that blocking or removing a friend no longer erases the case
-- (owner, 2026-12-26). Requires separate rollout approval: it enables no client feature and no switch.
-- The copy lasts while the case is open. Closing the case clears it; deleting either account still deletes the report.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';

-- The ids stay as plain values: they keep one report per message and outlive the thread they point to.
alter table public.movo_friend_reports
  drop constraint movo_friend_reports_connection_id_fkey,
  drop constraint movo_friend_reports_message_id_fkey,
  add column message_kind text,
  add column message_text text,
  add column message_sent_at timestamptz;
update public.movo_friend_reports r
  set message_kind=m.kind,message_sent_at=m.created_at,
    message_text=case when m.kind='text' and r.status in ('pending','escalated') then m.body end
  from public.movo_friend_messages m where r.reason='message' and m.id=r.message_id;
alter table public.movo_friend_reports add constraint movo_friend_report_copy_check check (
  case when reason='message' then message_kind is not null and message_kind in ('text','transaction') and message_sent_at is not null
      and (message_text is not null)=(message_kind='text' and status in ('pending','escalated'))
    else message_kind is null and message_text is null and message_sent_at is null end);

-- Clearing the copy is part of closing a case, whoever closes it. The server role gets no right to change the text itself.
create function public.movo_friend_report_clear_copy()
returns trigger language plpgsql security invoker set search_path='' as $$
begin
  if new.status not in ('pending','escalated') then new.message_text := null; end if;
  return new;
end $$;
revoke all on function public.movo_friend_report_clear_copy() from public,anon,authenticated,service_role;
create trigger movo_friend_report_clear_copy before update of status on public.movo_friend_reports
  for each row execute function public.movo_friend_report_clear_copy();

-- Unchanged except for the copy stored with a new message report.
create or replace function public.movo_friend_workspace(p_actor uuid, p_action text, p_data jsonb default '{}'::jsonb)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  rows jsonb;
  target_request public.movo_friend_requests;
  target_connection public.movo_friend_connections;
  target_message public.movo_friend_messages;
  request_id uuid;
  v_message_id uuid;
  receipt uuid;
  hits integer;
  deleted_count integer;
begin
  if p_actor is null or current_user <> 'service_role' then
    raise exception 'service_role_required' using errcode='42501';
  end if;
  -- Check current access without granting UPDATE on the Auth table. Existing
  -- foreign keys serialize report insertion with account/message deletion.
  perform 1 from auth.users u where u.id=p_actor and not coalesce(u.is_anonymous,false)
    and (u.email_confirmed_at is not null or u.phone_confirmed_at is not null);
  if not found or exists(select 1 from public.movo_account_erasure_requests where user_id=p_actor) then
    return jsonb_build_object('error','friend_access_unavailable');
  end if;

  if p_action='outgoing_requests' then
    select coalesce(jsonb_agg(jsonb_build_object('id',r.id,
      'handle',case when d.discoverable then d.handle else null end,'createdAt',r.created_at)
      order by r.created_at desc,r.id),'[]'::jsonb) into rows
    from (select * from public.movo_friend_requests where sender=p_actor
      and created_at>now()-interval '30 days' order by created_at desc,id limit 100) r
    join public.movo_friend_directory d on d.owner_id=r.recipient
    where not exists(select 1 from public.movo_friend_connections c
      where c.member_low=least(p_actor,r.recipient) and c.member_high=greatest(p_actor,r.recipient))
      and not exists(select 1 from public.movo_friend_blocks b
        where (b.blocker=p_actor and b.blocked=r.recipient) or (b.blocker=r.recipient and b.blocked=p_actor));
    return jsonb_build_object('outgoing',rows);
  elsif p_action='cancel_request' then
    if coalesce(p_data->>'requestId','') !~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then
      return jsonb_build_object('error','friend_request_unavailable');
    end if;
    request_id := (p_data->>'requestId')::uuid;
    select * into target_request from public.movo_friend_requests where id=request_id;
    if target_request.id is null then return jsonb_build_object('ok',true,'canceled',false); end if;
    if target_request.sender<>p_actor then return jsonb_build_object('error','friend_request_unavailable'); end if;
    -- Serialize with acceptance, decline, block and removal using their existing pair locks.
    perform pg_advisory_xact_lock(hashtextextended('movo-friends:'||least(p_actor,target_request.recipient)::text,0));
    perform pg_advisory_xact_lock(hashtextextended('movo-friends:'||greatest(p_actor,target_request.recipient)::text,0));
    delete from public.movo_friend_requests where id=request_id and sender=p_actor;
    get diagnostics deleted_count=row_count;
    return jsonb_build_object('ok',true,'canceled',deleted_count=1);
  elsif p_action='report_message' then
    if coalesce(p_data->>'connectionId','') !~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
      or coalesce(p_data->>'messageId','') !~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then
      return jsonb_build_object('error','friend_message_unavailable');
    end if;
    v_message_id := (p_data->>'messageId')::uuid;
    select * into target_connection from public.movo_friend_connections c
      where c.id=(p_data->>'connectionId')::uuid and (c.member_low=p_actor or c.member_high=p_actor)
      for key share;
    if target_connection.id is null then return jsonb_build_object('error','friend_message_unavailable'); end if;
    select * into target_message from public.movo_friend_messages m where m.id=v_message_id
      and m.connection_id=target_connection.id and m.sender_id<>p_actor;
    if target_message.id is null then return jsonb_build_object('error','friend_message_unavailable'); end if;
    perform pg_advisory_xact_lock(hashtextextended('movo-report:'||p_actor::text||':'||v_message_id::text,0));
    select r.id into receipt from public.movo_friend_reports r where r.reporter=p_actor and r.message_id=v_message_id;
    if receipt is not null then return jsonb_build_object('ok',true,'reportId',receipt); end if;
    insert into public.movo_friend_rate_limits as limits(owner_id,action,started_at,hits)
      values(p_actor,'report_message',now(),1) on conflict(owner_id,action) do update set
      hits=case when limits.started_at<=now()-interval '1 day' then 1 else limits.hits+1 end,
      started_at=case when limits.started_at<=now()-interval '1 day' then now() else limits.started_at end
      returning limits.hits into hits;
    if hits>25 then return jsonb_build_object('error','friend_rate_limit'); end if;
    -- The key share lock above keeps the thread in place until the copy is stored. A shared card is noted, never copied.
    insert into public.movo_friend_reports(reporter,reported,reason,connection_id,message_id,message_kind,message_text,message_sent_at)
      values(p_actor,target_message.sender_id,'message',target_connection.id,v_message_id,
        target_message.kind,case when target_message.kind='text' then target_message.body end,target_message.created_at)
      on conflict(reporter,message_id) where message_id is not null do nothing returning id into receipt;
    if receipt is null then select r.id into receipt from public.movo_friend_reports r where r.reporter=p_actor and r.message_id=v_message_id; end if;
    return jsonb_build_object('ok',true,'reportId',receipt);
  end if;
  return jsonb_build_object('error','invalid_action');
exception when foreign_key_violation then
  -- A deletion may finish between the access read and FK-protected insertion.
  return jsonb_build_object('error','friend_message_unavailable');
end;
$$;
comment on function public.movo_friend_workspace(uuid,text,jsonb) is
  'Service-only owner-scoped outgoing requests/cancellation and message reports. A report keeps the reported text until the case is closed; never a shared card or ledger data.';

-- Unchanged except that an opened case shows the copy instead of the thread.
create or replace function public.movo_friend_moderation_action(p_actor uuid,p_action text,p_report uuid default null,p_expected text default null)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
  r public.movo_friend_reports;
  rows jsonb;
  cursor_time timestamptz;
  next_cursor uuid;
begin
  if current_user<>'service_role' or (select auth.jwt()->>'role') is distinct from 'service_role' then
    raise exception 'service_role_required' using errcode='42501';
  end if;
  if p_actor is null or not exists(select 1 from auth.users where id=p_actor and not coalesce(is_anonymous,false)
      and (email_confirmed_at is not null or phone_confirmed_at is not null))
    or exists(select 1 from public.movo_account_erasure_requests where user_id=p_actor) then
    return jsonb_build_object('error','moderator_unavailable');
  end if;

  if p_action='list' then
    if p_report is not null then
      select created_at into cursor_time from public.movo_friend_reports
        where id=p_report and reporter is distinct from p_actor and reported is distinct from p_actor;
      if not found then return jsonb_build_object('error','cursor_unavailable'); end if;
    end if;
    with page as (
      select id,reason,status,reported,created_at from public.movo_friend_reports f
      where status in ('pending','escalated') and reporter is distinct from p_actor and reported is distinct from p_actor
        and not exists(select 1 from public.movo_account_erasure_requests e where e.user_id in (f.reporter,f.reported))
        and (p_report is null or (created_at,id)>(cursor_time,p_report))
      order by created_at,id limit 51
    ), numbered as (
      select *,row_number() over(order by created_at,id) as rn from page
    )
    select coalesce(jsonb_agg(to_jsonb(q)-'rn' order by q.created_at,q.id) filter(where rn<=50),'[]'::jsonb),
      case when count(*)>50 then (array_agg(id order by created_at,id))[50] else null end
      into rows,next_cursor from numbered q;
    return jsonb_build_object('reports',rows,'nextCursor',next_cursor);
  end if;

  if p_report is null or p_action is null or p_action not in ('inspect','reviewed','dismissed','escalated') then
    return jsonb_build_object('error','invalid_action');
  end if;
  -- The row lock orders a decision against another reviewer's decision and against opening the same case.
  select * into r from public.movo_friend_reports
    where id=p_report and reporter is distinct from p_actor and reported is distinct from p_actor for update;
  if not found or exists(select 1 from public.movo_account_erasure_requests where user_id in (r.reporter,r.reported)) then
    return jsonb_build_object('error','report_unavailable');
  end if;
  if p_action='inspect' then
    -- A closed case is no longer a way to read the message.
    if r.status not in ('pending','escalated') then return jsonb_build_object('error','report_unavailable'); end if;
    insert into public.movo_friend_report_access(report_id,actor_id,action) values(r.id,p_actor,'inspect');
    -- A shared transaction card is named as such; its amounts are not shown.
    return jsonb_build_object('id',r.id,'reason',r.reason,'status',r.status,'reported',r.reported,
      'messageKind',r.message_kind,'message',r.message_text,'sentAt',r.message_sent_at);
  end if;
  if p_expected is null or r.status<>p_expected or r.status not in ('pending','escalated') or r.status=p_action then
    return jsonb_build_object('error','report_changed');
  end if;
  update public.movo_friend_reports set status=p_action,reviewed_at=clock_timestamp(),reviewed_by=p_actor where id=r.id;
  insert into public.movo_friend_report_access(report_id,actor_id,action) values(r.id,p_actor,p_action);
  return jsonb_build_object('ok',true);
end $$;
commit;
