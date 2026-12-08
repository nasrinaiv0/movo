begin;
set local lock_timeout = '5s';

create table public.movo_ai_financial_consent (
  user_id uuid primary key references auth.users(id) on delete cascade,
  accepted_at timestamptz not null default now()
);
comment on table public.movo_ai_financial_consent is
  'A row authorizes optional NasrinAI chat and voice. Absence denies; deleting the row revokes consent.';

alter table public.movo_ai_financial_consent enable row level security;
revoke all on public.movo_ai_financial_consent from public, anon, authenticated, service_role;
grant select, delete on public.movo_ai_financial_consent to authenticated;
grant insert (user_id) on public.movo_ai_financial_consent to authenticated;

create policy movo_ai_consent_read_own on public.movo_ai_financial_consent
  for select to authenticated using ((select auth.uid()) = user_id);
create policy movo_ai_consent_grant_own on public.movo_ai_financial_consent
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy movo_ai_consent_revoke_own on public.movo_ai_financial_consent
  for delete to authenticated using ((select auth.uid()) = user_id);

commit;
