-- A revoke may commit between the RPC's first credential check and a write
-- (including time spent queued on a deduplication lock). Recheck at insertion
-- and hold a shared row lock through commit. FOR KEY SHARE would allow a
-- concurrent update of the non-key active flag.
set local lock_timeout = '3s';
create function public.movo_require_active_automation_device()
returns trigger language plpgsql security invoker set search_path = ''
as $$
begin
  perform 1 from public.movo_automation_tokens
    where token_hash = new.token_hash and user_id = new.user_id and active
    for share;
  if not found then
    raise exception 'token_invalid';
  end if;
  return new;
end;
$$;

revoke all on function public.movo_require_active_automation_device() from public, anon, authenticated, service_role;

create trigger movo_guard_automation_event
before insert on public.movo_automation_events
for each row execute function public.movo_require_active_automation_device();

create trigger movo_guard_automation_inbox
before insert on public.movo_automation_inbox
for each row execute function public.movo_require_active_automation_device();
