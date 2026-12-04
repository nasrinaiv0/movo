-- Owner studio (20261204090000_owner_app_studio.sql) against a disposable database only.
begin;
insert into auth.users(id,email_confirmed_at) values
 ('00000000-0000-4000-8000-00000000c001',now()),('00000000-0000-4000-8000-00000000c002',now());

-- Service role: audited, conflict-checked setting saves and store figures.
select set_config('request.jwt.claims','{"role":"service_role"}',true);
set local role service_role;
do $$
declare v_at timestamptz; v_again timestamptz; v_id uuid; v_n integer;
begin
  v_at:=public.movo_owner_config_set('00000000-0000-4000-8000-00000000c001','seasonal_theme',
    '{"mode":"theme","theme":"christmas","startsOn":"","endsOn":"","holidays":["christmas"]}',null);
  if v_at is null then raise exception 'first save failed'; end if;
  if public.movo_owner_config_set('00000000-0000-4000-8000-00000000c001','seasonal_theme','{"mode":"off"}',null) is not null
  then raise exception 'second first-save overwrote an existing setting'; end if;
  if public.movo_owner_config_set('00000000-0000-4000-8000-00000000c001','seasonal_theme','{"mode":"off"}',v_at - interval '1 second') is not null
  then raise exception 'stale save overwrote newer setting'; end if;
  v_again:=public.movo_owner_config_set('00000000-0000-4000-8000-00000000c001','seasonal_theme','{"mode":"auto"}',v_at);
  if v_again is null or v_again <= v_at then raise exception 'conflict-checked save failed'; end if;
  perform public.movo_owner_config_set('00000000-0000-4000-8000-00000000c001','owner_dashboard','{"cards":["kpis"],"landing":"overview","refreshMinutes":0}',null);
  perform public.movo_owner_config_set('00000000-0000-4000-8000-00000000c001','loading_screen','{"enabled":true,"title":"MOVO","tagline":"","palette":"midnight","holiday":true,"startsOn":"","endsOn":""}',null);
  begin
    perform public.movo_owner_config_set('00000000-0000-4000-8000-00000000c001','api_keys','{"secret":"x"}',null);
    raise exception 'unknown setting key accepted';
  exception when invalid_parameter_value then null; end;
  begin
    perform public.movo_owner_config_set('00000000-0000-4000-8000-00000000c001','announcement','["not","an","object"]',null);
    raise exception 'non-object setting accepted';
  exception when invalid_parameter_value then null; end;
  select count(*) into v_n from public.movo_owner_audit_log where action='config_update';
  if v_n<>4 then raise exception 'config audit rows: %',v_n; end if;

  v_id:=public.movo_owner_store_metric_save('00000000-0000-4000-8000-00000000c001','apple',current_date,1200,4.8,310,95,'App Store Connect');
  if public.movo_owner_store_metric_save('00000000-0000-4000-8000-00000000c001','apple',current_date,1250,4.8,312,96,'corrected')<>v_id
  then raise exception 'same store and day should update in place'; end if;
  if (select downloads from public.movo_owner_store_metrics where id=v_id)<>1250 then raise exception 'correction not saved'; end if;
  begin
    perform public.movo_owner_store_metric_save('00000000-0000-4000-8000-00000000c001','apple',current_date,null,null,null,null,'');
    raise exception 'empty store figures accepted';
  exception when invalid_parameter_value then null; end;
  begin
    perform public.movo_owner_store_metric_save('00000000-0000-4000-8000-00000000c001','apple',current_date,1,7,null,null,'');
    raise exception 'rating above 5 accepted';
  exception when check_violation then null; end;
  if not public.movo_owner_store_metric_delete('00000000-0000-4000-8000-00000000c001',v_id) then raise exception 'delete failed'; end if;
  if public.movo_owner_store_metric_delete('00000000-0000-4000-8000-00000000c001',v_id) then raise exception 'double delete reported success'; end if;
  select count(*) into v_n from public.movo_owner_audit_log where action in ('store_metric_save','store_metric_delete');
  if v_n<>3 then raise exception 'store audit rows: %',v_n; end if;
end $$;
reset role;

-- Signed-in people and visitors: read the public settings only; never write, never see the owner's own settings,
-- who changed a setting, or store figures; never call the owner functions.
do $$
declare r text; n integer;
begin
  foreach r in array array['anon','authenticated'] loop
    perform set_config('request.jwt.claims',format('{"role":"%s","sub":"00000000-0000-4000-8000-00000000c002"}',r),true);
    execute format('set local role %I',r);
    select count(*) into n from public.movo_app_config;
    if n<>2 then raise exception '% sees % settings (expected the public holiday theme and loading screen only)',r,n; end if;
    if exists(select 1 from public.movo_app_config where key='owner_dashboard') then raise exception '% read owner settings',r; end if;
    begin perform updated_by from public.movo_app_config; raise exception '% read updated_by',r; exception when insufficient_privilege then null; end;
    begin update public.movo_app_config set value='{}' where key='seasonal_theme'; raise exception '% updated settings',r; exception when insufficient_privilege then null; end;
    begin insert into public.movo_app_config(key,value) values('announcement','{}'); raise exception '% inserted settings',r; exception when insufficient_privilege then null; end;
    begin delete from public.movo_app_config; raise exception '% deleted settings',r; exception when insufficient_privilege then null; end;
    begin perform 1 from public.movo_owner_store_metrics; raise exception '% read store figures',r; exception when insufficient_privilege then null; end;
    begin perform public.movo_owner_config_set('00000000-0000-4000-8000-00000000c002','seasonal_theme','{}',null); raise exception '% called config_set',r; exception when insufficient_privilege then null; end;
    begin perform public.movo_owner_store_metric_save('00000000-0000-4000-8000-00000000c002','apple',current_date,1,null,null,null,''); raise exception '% saved store figures',r; exception when insufficient_privilege then null; end;
    begin perform public.movo_owner_store_metric_delete('00000000-0000-4000-8000-00000000c002',gen_random_uuid()); raise exception '% deleted store figures',r; exception when insufficient_privilege then null; end;
    reset role;
  end loop;
end $$;

-- The service-role check inside each function holds even for a role that could execute it.
do $$
begin
  perform set_config('request.jwt.claims','{"role":"authenticated"}',true);
  begin
    perform public.movo_owner_config_set('00000000-0000-4000-8000-00000000c001','seasonal_theme','{}',null);
    raise exception 'config_set ran without the service role claim';
  exception when insufficient_privilege then null; end;
end $$;
rollback;
