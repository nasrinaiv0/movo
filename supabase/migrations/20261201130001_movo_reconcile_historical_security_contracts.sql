begin;
-- Forward reconciliation only. Historical files are immutable; this is NOT a
-- replay of the earlier store-entitlement migration.
alter function public.log_automation_transaction_v2(text,text,uuid,uuid,text,numeric,text,text,text,timestamptz,text,text,text)
  set search_path = pg_catalog, pg_temp;
alter function public.log_automation_transfer(text,text,uuid,uuid,uuid,numeric,text,timestamptz,text,text,text)
  set search_path = pg_catalog, pg_temp;

-- Preserve the documented hosted column-only Auth visibility contract.
grant select (id, email_confirmed_at, phone_confirmed_at, created_at, last_sign_in_at)
  on auth.users to service_role;

-- The historical permissive policy remains bounded by the restrictive paid
-- read policy. Explicitly keep the paid predicate in this forward definition.
drop policy if exists "Authenticated users can read premium card styles" on storage.objects;
create policy "Authenticated users can read premium card styles"
  on storage.objects for select to authenticated
  using (bucket_id = 'premium-stickers' and
         (public.movo_plan_status((select auth.uid()))->>'tier') in ('pro','pro_plus'));
commit;
