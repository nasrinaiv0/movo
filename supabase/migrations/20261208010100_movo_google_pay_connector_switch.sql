-- Existing registered Google Pay automations keep working. Newly registered devices opt in.
begin;
set local lock_timeout = '5s';
alter table public.movo_automation_tokens
  add column google_pay_enabled boolean not null default true;
alter table public.movo_automation_tokens
  alter column google_pay_enabled set default false;
commit;
