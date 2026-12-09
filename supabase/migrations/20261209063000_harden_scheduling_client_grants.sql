-- Preserve owner CRUD while removing client privileges outside row-level security.
begin;
set local lock_timeout = '3s';
set local statement_timeout = '45s';

do $scheduling_grants$
declare
  target text;
  relation regclass;
  privilege text;
  owner_crud constant text[] := array['SELECT', 'INSERT', 'UPDATE', 'DELETE'];
  table_privileges constant text[] := owner_crud || array['TRUNCATE', 'REFERENCES', 'TRIGGER', 'MAINTAIN'];
  tables constant text[] := array['scheduled_transactions', 'payment_reminder_events', 'payment_reminder_preferences'];
  service_grants_before jsonb;
  service_grants_after jsonb;
begin
  select jsonb_agg(has_table_privilege('service_role', format('public.%I', t), p) order by t, p)
    into service_grants_before
    from unnest(tables) t cross join unnest(table_privileges) p;

  revoke all privileges on table public.scheduled_transactions, public.payment_reminder_events,
    public.payment_reminder_preferences from PUBLIC, anon;
  revoke truncate, references, trigger, maintain on table public.scheduled_transactions,
    public.payment_reminder_events, public.payment_reminder_preferences from authenticated;

  foreach target in array tables loop
    relation := format('public.%I', target)::regclass;
    if not (select relrowsecurity from pg_catalog.pg_class where oid = relation) then
      raise exception 'Scheduling table requires RLS: %', target;
    end if;
    foreach privilege in array table_privileges loop
      if has_table_privilege('anon', relation, privilege)
         or has_table_privilege('authenticated', relation, privilege) is distinct from (privilege = any(owner_crud)) then
        raise exception 'Unexpected scheduling client grant: % %', target, privilege;
      end if;
    end loop;
    if has_any_column_privilege('anon', relation, 'SELECT, INSERT, UPDATE, REFERENCES') then
      raise exception 'Unexpected anonymous scheduling column grant: %', target;
    end if;
  end loop;

  select jsonb_agg(has_table_privilege('service_role', format('public.%I', t), p) order by t, p)
    into service_grants_after
    from unnest(tables) t cross join unnest(table_privileges) p;
  if service_grants_before is distinct from service_grants_after then
    raise exception 'Scheduling service grants changed';
  end if;
end
$scheduling_grants$;
commit;
