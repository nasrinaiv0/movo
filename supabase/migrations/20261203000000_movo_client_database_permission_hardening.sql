-- Forward-only client ACL hardening. Never replay historical migrations.
begin;
set local lock_timeout='3s';
set local statement_timeout='45s';
do $hardening$
declare
  t text; p text; before_service jsonb; after_service jsonb;
  tables constant text[] := array['payment_attempts','financial_bills','financial_loans','financial_receivables','savings_goals'];
  privileges constant text[] := array['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER','MAINTAIN'];
begin
  select jsonb_agg(jsonb_build_array(tn,priv,has_table_privilege('service_role',format('public.%I',tn),priv)) order by tn,priv)
    into before_service from unnest(tables) tn cross join unnest(privileges) priv;
  foreach t in array tables loop
    if not (select relrowsecurity from pg_class where oid=format('public.%I',t)::regclass) then
      raise exception 'RLS missing on %',t;
    end if;
    foreach p in array array['SELECT','INSERT','UPDATE','DELETE'] loop
      if not has_table_privilege('authenticated',format('public.%I',t),p) then
        raise exception 'Owner CRUD prerequisite missing: % %',t,p;
      end if;
    end loop;
  end loop;
  revoke all privileges on table public.payment_attempts from anon;
  revoke truncate, references, trigger, maintain on table
    public.payment_attempts, public.financial_bills, public.financial_loans,
    public.financial_receivables, public.savings_goals from authenticated;
  foreach t in array tables loop
    foreach p in array privileges loop
      if has_table_privilege('anon',format('public.%I',t),p) then
        raise exception 'Unexpected anonymous privilege on %: %',t,p;
      end if;
      if has_table_privilege('authenticated',format('public.%I',t),p)
         is distinct from (p in ('SELECT','INSERT','UPDATE','DELETE')) then
        raise exception 'Unexpected effective authenticated privilege on %: %',t,p;
      end if;
    end loop;
  end loop;
  select jsonb_agg(jsonb_build_array(tn,priv,has_table_privilege('service_role',format('public.%I',tn),priv)) order by tn,priv)
    into after_service from unnest(tables) tn cross join unnest(privileges) priv;
  if before_service is distinct from after_service then raise exception 'service privilege drift'; end if;
end
$hardening$;
commit;
