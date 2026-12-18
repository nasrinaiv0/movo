-- Metadata only. Run on the intended Supabase project before planning a rollout.
-- Every returned row needs review. Zero rows cannot certify operational safety.
with expected_rpc(signature) as (
  values ('public.movo_friend_workspace(uuid,text,jsonb)'),
         ('public.movo_clear_cloud_records(uuid)'),
         ('public.movo_finish_account_erasure(uuid)'),
         ('public.movo_save_reportable_ai_turn(uuid,uuid,text,text)'),
         ('public.movo_report_ai_message(uuid,uuid,text)'),
         ('public.movo_ai_moderation_action(uuid,text,uuid,text)'),
         ('public.movo_prune_ai_moderation(integer)')
), expected_table(relation) as (
  values ('public.movo_ai_financial_consent'), ('public.movo_account_erasure_requests'),
         ('public.movo_friend_reports'), ('public.movo_ai_reports'),
         ('public.movo_ai_report_rate'), ('public.movo_ai_moderation_access')
), findings as (
  select signature as component,
         case when p.oid is null then 'missing function'
              when has_function_privilege('anon', p.oid, 'execute')
                or has_function_privilege('authenticated', p.oid, 'execute')
                then 'unexpected client execution'
              when not has_function_privilege('service_role', p.oid, 'execute')
                then 'missing server execution'
         end as issue
  from expected_rpc left join pg_catalog.pg_proc p on p.oid = to_regprocedure(signature)
  union all
  select relation,
         case when c.oid is null then 'missing table'
              when c.relkind not in ('r','p') or not c.relrowsecurity then 'expected table with RLS'
         end
  from expected_table left join pg_catalog.pg_class c on c.oid = to_regclass(relation)
)
select component, issue from findings where issue is not null order by component;
