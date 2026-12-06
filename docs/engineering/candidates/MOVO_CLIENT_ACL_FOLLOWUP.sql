-- Review-only forward ACL candidate; not in the deployment migration directory.
-- Generate an ordered migration using the pinned CLI in disposable CI.
begin;
set local lock_timeout = '3s';
set local statement_timeout = '45s';
set local search_path = pg_catalog;
do $acl$
declare
  t text; p text; rel regclass;
  before_kept jsonb; after_kept jsonb;
  reminder_tables constant text[] := array[
    'payment_reminder_events','payment_reminder_preferences','scheduled_transactions'];
  maintenance_tables constant text[] := array[
    'accounting_postings','bill_occurrences','bill_payments','budgets',
    'financial_accounts','goal_allocations','loan_events','movo_ai_conversations',
    'movo_ai_messages','profiles','receivable_events','transactions'];
  all_privileges constant text[] := array[
    'SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER','MAINTAIN'];
  owner_crud constant text[] := array['SELECT','INSERT','UPDATE','DELETE'];
begin
  -- Never infer rights from default ACLs, grant privileges, or repair old migrations.
  -- Preserve effective service privileges and every unrelated client table privilege.
  foreach t in array reminder_tables || maintenance_tables loop
    rel := format('public.%I',t)::regclass;
    if not exists (select 1 from pg_class where oid=rel and relkind in ('r','p') and relrowsecurity) then
      raise exception 'Expected RLS-enabled table: %',t;
    end if;
    if t=any(reminder_tables) then
      foreach p in array owner_crud loop
        if not has_table_privilege('authenticated',rel,p) then
          raise exception 'Existing owner CRUD required: % %',t,p;
        end if;
      end loop;
    end if;
  end loop;
  select jsonb_agg(jsonb_build_array(tn,rn,priv,has_table_privilege(rn,format('public.%I',tn),priv)) order by tn,rn,priv)
    into before_kept
    from unnest(reminder_tables || maintenance_tables) tn
    cross join unnest(array['anon','authenticated','service_role']) rn
    cross join unnest(all_privileges) priv
    where not (tn=any(reminder_tables) and (rn='anon' or (rn='authenticated' and priv<>all(owner_crud))))
      and not (tn=any(maintenance_tables) and rn='authenticated' and priv='MAINTAIN');
  foreach t in array reminder_tables loop
    execute format('revoke all privileges on table public.%I from anon',t);
    execute format('revoke truncate, references, trigger, maintain on table public.%I from authenticated',t);
    foreach p in array all_privileges loop
      if has_table_privilege('anon',format('public.%I',t),p)
        or has_table_privilege('authenticated',format('public.%I',t),p) is distinct from (p=any(owner_crud)) then
        raise exception 'Unexpected effective client ACL: % %',t,p;
      end if;
    end loop;
    -- A surviving inherited or column grant is a review hold, not an excuse
    -- to broaden this candidate by revoking unrelated roles.
    foreach p in array array['SELECT','INSERT','UPDATE','REFERENCES'] loop
      if has_any_column_privilege('anon',format('public.%I',t),p) then
        raise exception 'Unexpected anonymous column ACL: % %',t,p;
      end if;
    end loop;
    if has_any_column_privilege('authenticated',format('public.%I',t),'REFERENCES') then
      raise exception 'Unexpected authenticated column REFERENCES: %',t;
    end if;
  end loop;
  foreach t in array maintenance_tables loop
    execute format('revoke maintain on table public.%I from authenticated',t);
    if has_table_privilege('authenticated',format('public.%I',t),'MAINTAIN') then
      raise exception 'Inherited maintenance privilege remains: %',t;
    end if;
  end loop;
  select jsonb_agg(jsonb_build_array(tn,rn,priv,has_table_privilege(rn,format('public.%I',tn),priv)) order by tn,rn,priv)
    into after_kept
    from unnest(reminder_tables || maintenance_tables) tn
    cross join unnest(array['anon','authenticated','service_role']) rn
    cross join unnest(all_privileges) priv
    where not (tn=any(reminder_tables) and (rn='anon' or (rn='authenticated' and priv<>all(owner_crud))))
      and not (tn=any(maintenance_tables) and rn='authenticated' and priv='MAINTAIN');
  if before_kept is distinct from after_kept then
    raise exception 'Unrelated effective table ACL drift';
  end if;
end
$acl$;
commit;
