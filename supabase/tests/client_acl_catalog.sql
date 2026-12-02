-- Schema metadata only. No customer rows or function source returned.
WITH settings AS MATERIALIZED (SELECT set_config('search_path','pg_catalog',true)),
relations AS MATERIALIZED (
 SELECT c.*,n.nspname AS schema_name FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace CROSS JOIN settings
 WHERE n.nspname='public' AND c.relkind IN ('r','p','v','m','S','f')
 OR n.nspname='storage' AND c.relname IN ('objects','buckets')
 OR n.nspname='auth' AND c.relname='users'
),
objects AS (
 SELECT 'relation' AS kind, schema_name||'.'||relname AS key, jsonb_build_array(relkind,relrowsecurity,relforcerowsecurity,pg_get_userbyid(relowner),reloptions,
 CASE WHEN relkind IN ('v','m') THEN pg_get_viewdef(oid,false) END,
 (SELECT jsonb_agg(jsonb_build_array(r,p,has_table_privilege(r,relations.oid,p)) ORDER BY r,p) FROM unnest(ARRAY['anon','authenticated','service_role']) r CROSS JOIN unnest(ARRAY['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER','MAINTAIN']) p WHERE relkind IN ('r','p','v','m','f'))) AS spec FROM relations
 UNION ALL SELECT 'column',r.schema_name||'.'||r.relname||'.'||a.attname,
 jsonb_build_array(format_type(a.atttypid,a.atttypmod),a.attnotnull,a.attidentity,a.attgenerated,pg_get_expr(d.adbin,d.adrelid,false),a.attacl::text)
 FROM relations r JOIN pg_attribute a ON a.attrelid=r.oid LEFT JOIN pg_attrdef d ON d.adrelid=a.attrelid AND d.adnum=a.attnum WHERE a.attnum>0 AND NOT a.attisdropped
 UNION ALL SELECT 'constraint',r.schema_name||'.'||r.relname||'.'||k.conname,jsonb_build_array(pg_get_constraintdef(k.oid,false),k.convalidated,k.condeferrable,k.condeferred)
 FROM relations r JOIN pg_constraint k ON k.conrelid=r.oid
 UNION ALL SELECT 'index',r.schema_name||'.'||r.relname||'.'||c.relname,jsonb_build_array(pg_get_indexdef(c.oid),i.indisvalid,i.indisready,i.indisunique,i.indisprimary)
 FROM relations r JOIN pg_index i ON i.indrelid=r.oid JOIN pg_class c ON c.oid=i.indexrelid
 UNION ALL SELECT 'trigger',r.schema_name||'.'||r.relname||'.'||t.tgname,jsonb_build_array(pg_get_triggerdef(t.oid,false),t.tgenabled)
 FROM relations r JOIN pg_trigger t ON t.tgrelid=r.oid WHERE NOT t.tgisinternal
 UNION ALL SELECT 'policy',r.schema_name||'.'||r.relname||'.'||p.polname,jsonb_build_array(p.polcmd,p.polpermissive,(SELECT jsonb_agg(CASE WHEN a=0 THEN 'PUBLIC' ELSE pg_get_userbyid(a) END ORDER BY CASE WHEN a=0 THEN 'PUBLIC' ELSE pg_get_userbyid(a) END) FROM unnest(p.polroles) a),pg_get_expr(p.polqual,p.polrelid,false),pg_get_expr(p.polwithcheck,p.polrelid,false))
 FROM relations r JOIN pg_policy p ON p.polrelid=r.oid
 UNION ALL SELECT 'routine',n.nspname||'.'||p.proname||'('||pg_get_function_identity_arguments(p.oid)||')',jsonb_build_array(replace(pg_get_functiondef(p.oid),chr(13)||chr(10),chr(10)),pg_get_userbyid(p.proowner),p.proconfig,p.prosecdef,p.provolatile,(SELECT jsonb_agg(jsonb_build_array(r,has_function_privilege(r,p.oid,'EXECUTE')) ORDER BY r) FROM unnest(ARRAY['anon','authenticated','service_role']) r))
 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace CROSS JOIN settings WHERE n.nspname='public' AND p.prokind IN ('f','p')
 UNION ALL SELECT 'sequence',r.schema_name||'.'||r.relname,jsonb_build_array(format_type(s.seqtypid,NULL),s.seqstart,s.seqincrement,s.seqmax,s.seqmin,s.seqcache,s.seqcycle,(SELECT jsonb_agg(jsonb_build_array(x,p,has_sequence_privilege(x,r.oid,p)) ORDER BY x,p) FROM unnest(ARRAY['anon','authenticated','service_role']) x CROSS JOIN unnest(ARRAY['SELECT','USAGE','UPDATE']) p)) FROM relations r JOIN pg_sequence s ON s.seqrelid=r.oid
)
SELECT jsonb_build_object('server_major',current_setting('server_version_num')::int/10000,'objects',jsonb_object_agg(kind||':'||key,encode(sha256(convert_to(spec::text,'UTF8')),'hex') ORDER BY kind,key)) AS catalog FROM objects;
