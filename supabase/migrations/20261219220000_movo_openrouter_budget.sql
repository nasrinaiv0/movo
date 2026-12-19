-- Coarse per-request holds and provider-reported charges, denominated in millionths of a US dollar.
-- No transcript, financial data, identity sent to a provider, token or model response is stored here.
begin;
create table if not exists public.movo_ai_meter (
  id uuid primary key default gen_random_uuid(),
  actor uuid references auth.users(id) on delete set null,
  service text not null check (service in ('chat','receipt','transcription')),
  booked_at timestamptz not null default clock_timestamp(),
  held integer not null check (held between 1 and 10000000),
  billed bigint check (billed >= 0 and billed <= 1000000000)
);
alter table public.movo_ai_meter enable row level security;
revoke all on table public.movo_ai_meter from public, anon, authenticated, service_role;
grant select, insert, delete on table public.movo_ai_meter to service_role;
grant update (billed) on table public.movo_ai_meter to service_role;
create index if not exists movo_ai_meter_time on public.movo_ai_meter(booked_at);
create index if not exists movo_ai_meter_actor on public.movo_ai_meter(actor,booked_at);

-- Service API only. The paid tier and UUID come from a verified server lookup.
create or replace function public.movo_reserve_ai_request(p_actor uuid, p_service text, p_extended boolean)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  charge integer := case p_service when 'chat' then 45000 when 'receipt' then 120000 when 'transcription' then 25000 end;
  current_utc timestamp;
  first_day timestamptz;
  today timestamptz;
  day_count bigint;
  day_amount bigint;
  month_amount bigint;
  request_id uuid;
begin
  if current_user <> 'service_role' or (select auth.jwt()->>'role') is distinct from 'service_role' then
    raise exception 'service_role_required' using errcode='42501';
  end if;
  if p_actor is null or charge is null or current_setting('transaction_isolation') <> 'read committed' then return null; end if;
  -- All instances share one bucket. Never hold this lock over provider I/O.
  perform pg_catalog.pg_advisory_xact_lock(1881600518, 20);
  current_utc := clock_timestamp() at time zone 'UTC';
  today := date_trunc('day',current_utc) at time zone 'UTC';
  first_day := date_trunc('month',current_utc) at time zone 'UTC';
  delete from public.movo_ai_meter where booked_at < first_day - interval '32 days';
  select count(*) filter (where actor=p_actor and booked_at>=today),
         coalesce(sum(coalesce(billed,held)) filter (where booked_at>=today),0),
         coalesce(sum(coalesce(billed,held)),0)
    into day_count,day_amount,month_amount
    from public.movo_ai_meter where booked_at>=first_day;
  if day_count >= (case when p_extended is true then 16 else 10 end)
    or day_amount+charge>320000 or month_amount+charge>10000000 then return null; end if;
  insert into public.movo_ai_meter(actor,service,held) values(p_actor,p_service,charge) returning id into request_id;
  return request_id;
end $$;
revoke all on function public.movo_reserve_ai_request(uuid,text,boolean) from public, anon, authenticated, service_role;
grant execute on function public.movo_reserve_ai_request(uuid,text,boolean) to service_role;

create or replace function public.movo_record_ai_charge(p_actor uuid,p_id uuid,p_billed bigint)
returns boolean language plpgsql security invoker set search_path = '' as $$
begin
  if current_user <> 'service_role' or (select auth.jwt()->>'role') is distinct from 'service_role' then
    raise exception 'service_role_required' using errcode='42501';
  end if;
  if p_billed is null or p_billed<0 or p_billed>1000000000 then return false; end if;
  perform pg_catalog.pg_advisory_xact_lock(1881600518, 20);
  update public.movo_ai_meter set billed=p_billed where id=p_id and actor=p_actor and billed is null;
  return found;
end $$;
revoke all on function public.movo_record_ai_charge(uuid,uuid,bigint) from public, anon, authenticated, service_role;
grant execute on function public.movo_record_ai_charge(uuid,uuid,bigint) to service_role;

create or replace function public.movo_ai_meter_summary()
returns table(service text, requests bigint, unconfirmed bigint, booked_microusd numeric, billed_microusd numeric)
language sql stable security invoker set search_path = '' as $$
  select m.service,count(*),count(*) filter(where m.billed is null),
         sum(coalesce(m.billed,m.held)),coalesce(sum(m.billed),0)
  from public.movo_ai_meter as m
  where current_user='service_role' and (select auth.jwt()->>'role')='service_role'
    and booked_at >= date_trunc('month',now() at time zone 'UTC') at time zone 'UTC'
  group by m.service
$$;
revoke all on function public.movo_ai_meter_summary() from public, anon, authenticated, service_role;
grant execute on function public.movo_ai_meter_summary() to service_role;
commit;
