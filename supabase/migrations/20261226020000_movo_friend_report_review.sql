-- Review desk for reports about friends. Requires separate rollout approval: it enables no client feature and no switch.
-- A report keeps its references only. Message text stays in the thread and is read for one open case at a time.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';

alter table public.movo_friend_reports
  add column status text not null default 'pending'
    constraint movo_friend_reports_status_check check (status in ('pending','reviewed','dismissed','escalated')),
  add column reviewed_at timestamptz,
  add column reviewed_by uuid references auth.users(id) on delete set null;
create index movo_friend_reports_open_idx on public.movo_friend_reports(created_at,id) where status in ('pending','escalated');
create index movo_friend_reports_reviewer_idx on public.movo_friend_reports(reviewed_by);
-- The hosted default lets the server role rewrite or remove any report. It only ever adds, reads and decides.
revoke all on public.movo_friend_reports from service_role;
grant select,insert on public.movo_friend_reports to service_role;
grant update(status,reviewed_at,reviewed_by) on public.movo_friend_reports to service_role;

-- Who opened or decided a case, and when. Never the message itself.
create table public.movo_friend_report_access (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.movo_friend_reports(id) on delete cascade,
  actor_id uuid references auth.users(id) on delete set null,
  action text not null check (action in ('inspect','reviewed','dismissed','escalated')),
  created_at timestamptz not null default now()
);
create index movo_friend_report_access_report_idx on public.movo_friend_report_access(report_id);
create index movo_friend_report_access_actor_idx on public.movo_friend_report_access(actor_id);
alter table public.movo_friend_report_access enable row level security;
revoke all on public.movo_friend_report_access from public,anon,authenticated,service_role;
grant select,insert on public.movo_friend_report_access to service_role;

-- Called only by the owner API after MFA and the moderator list. The database still refuses anyone who is part of the case.
create function public.movo_friend_moderation_action(p_actor uuid,p_action text,p_report uuid default null,p_expected text default null)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
  r public.movo_friend_reports;
  m public.movo_friend_messages;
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
    if r.message_id is not null then
      select * into m from public.movo_friend_messages where id=r.message_id and connection_id=r.connection_id and sender_id=r.reported;
      if not found then return jsonb_build_object('error','report_unavailable'); end if;
    end if;
    insert into public.movo_friend_report_access(report_id,actor_id,action) values(r.id,p_actor,'inspect');
    -- A shared transaction card is named as such; its amounts are not shown.
    return jsonb_build_object('id',r.id,'reason',r.reason,'status',r.status,'reported',r.reported,
      'messageKind',m.kind,'message',case when m.kind='text' then m.body end,'sentAt',m.created_at);
  end if;
  if p_expected is null or r.status<>p_expected or r.status not in ('pending','escalated') or r.status=p_action then
    return jsonb_build_object('error','report_changed');
  end if;
  update public.movo_friend_reports set status=p_action,reviewed_at=clock_timestamp(),reviewed_by=p_actor where id=r.id;
  insert into public.movo_friend_report_access(report_id,actor_id,action) values(r.id,p_actor,p_action);
  return jsonb_build_object('ok',true);
end $$;
revoke all on function public.movo_friend_moderation_action(uuid,text,uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.movo_friend_moderation_action(uuid,text,uuid,text) to service_role;
comment on function public.movo_friend_moderation_action(uuid,text,uuid,text) is
  'Service-only review of friend reports: open cases, one message at a time, no review of a case you are part of, every opening and decision recorded.';
commit;
