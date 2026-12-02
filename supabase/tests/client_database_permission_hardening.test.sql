-- Disposable PostgreSQL only. No real customer rows; all changes rolled back.
begin;
insert into auth.users(id,email_confirmed_at,created_at) values
 ('00000000-0000-4000-8000-000000009901',now(),now()),
 ('00000000-0000-4000-8000-000000009902',now(),now());
insert into public.movo_manual_plan_grants(user_id,tier,expires_at,reason)
select id,'pro',now()+interval '1 day','fictional ACL test' from auth.users
where id in ('00000000-0000-4000-8000-000000009901','00000000-0000-4000-8000-000000009902');
do $test$
declare
  a constant uuid := '00000000-0000-4000-8000-000000009901';
  b constant uuid := '00000000-0000-4000-8000-000000009902';
  t text; p text; cols text; vals text; n integer; own_id uuid; foreign_id uuid;
begin
  foreach t in array array['payment_attempts','financial_bills','financial_loans','financial_receivables','savings_goals'] loop
    foreach p in array array['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER','MAINTAIN'] loop
      if has_table_privilege('anon',format('public.%I',t),p) then raise exception 'anon % %',t,p; end if;
      if has_table_privilege('authenticated',format('public.%I',t),p)
         is distinct from (p in ('SELECT','INSERT','UPDATE','DELETE')) then raise exception 'auth % %',t,p; end if;
      if not has_table_privilege('service_role',format('public.%I',t),p) then raise exception 'service % %',t,p; end if;
    end loop;
    case t
      when 'payment_attempts' then cols:='source_type,source_id,due_date,status'; vals:='''bill'',''fictional'',current_date,''failed''';
      when 'financial_bills' then cols:='name,amount,first_due_date'; vals:='''fictional bill'',10,current_date';
      when 'financial_loans' then cols:='name,principal_amount,outstanding_principal'; vals:='''fictional loan'',10,10';
      when 'financial_receivables' then cols:='name,opening_amount,outstanding_amount'; vals:='''fictional receivable'',10,10';
      when 'savings_goals' then cols:='name,target_amount'; vals:='''fictional goal'',10';
    end case;
    foreign_id:=gen_random_uuid(); own_id:=gen_random_uuid();
    -- The plan trigger requires a signed-in owner: create B's row as B (superuser still bypasses RLS).
    perform set_config('request.jwt.claim.sub',b::text,true);
    perform set_config('request.jwt.claims',jsonb_build_object('sub',b,'role','authenticated')::text,true);
    execute format('insert into public.%I(id,user_id,%s) values ($1,$2,%s)',t,cols,vals) using foreign_id,b;
    perform set_config('request.jwt.claim.sub',a::text,true);
    perform set_config('request.jwt.claims',jsonb_build_object('sub',a,'role','authenticated')::text,true);
    set local role authenticated;
    execute format('insert into public.%I(id,user_id,%s) values ($1,$2,%s)',t,cols,vals) using own_id,a;
    execute format('select count(*) from public.%I where id=$1',t) into n using own_id;
    if n<>1 then raise exception 'own row unavailable: %',t; end if;
    execute format('update public.%I set user_id=user_id where id=$1',t) using own_id;
    get diagnostics n=row_count; if n<>1 then raise exception 'own update unavailable: %',t; end if;
    execute format('select count(*) from public.%I where id=$1',t) into n using foreign_id;
    if n<>0 then raise exception 'cross-tenant read: %',t; end if;
    execute format('update public.%I set user_id=user_id where id=$1',t) using foreign_id;
    get diagnostics n=row_count; if n<>0 then raise exception 'cross-tenant update: %',t; end if;
    execute format('delete from public.%I where id=$1',t) using foreign_id;
    get diagnostics n=row_count; if n<>0 then raise exception 'cross-tenant delete: %',t; end if;
    begin
      execute format('insert into public.%I(user_id,%s) values ($1,%s)',t,cols,vals) using b;
      raise exception 'cross-tenant insert: %',t;
    exception when insufficient_privilege then null; end;
    begin
      execute format('truncate table public.%I cascade',t);
      raise exception 'authenticated truncate unexpectedly allowed: %',t;
    exception when insufficient_privilege then null; end;
    execute format('delete from public.%I where id=$1',t) using own_id;
    get diagnostics n=row_count; if n<>1 then raise exception 'own delete unavailable: %',t; end if;
    reset role;
    perform set_config('request.jwt.claim.sub','',true);
    perform set_config('request.jwt.claims','{"role":"anon"}',true);
    set local role anon;
    begin execute format('select count(*) from public.%I',t) into n; raise exception 'anon select: %',t; exception when insufficient_privilege then null; end;
    begin execute format('insert into public.%I(user_id,%s) values ($1,%s)',t,cols,vals) using b; raise exception 'anon insert: %',t; exception when insufficient_privilege then null; end;
    begin execute format('update public.%I set user_id=user_id where id=$1',t) using foreign_id; raise exception 'anon update: %',t; exception when insufficient_privilege then null; end;
    begin execute format('delete from public.%I where id=$1',t) using foreign_id; raise exception 'anon delete: %',t; exception when insufficient_privilege then null; end;
    begin execute format('truncate table public.%I cascade',t); raise exception 'anon truncate: %',t; exception when insufficient_privilege then null; end;
    reset role;
    execute format('select count(*) from public.%I where id=$1',t) into n using foreign_id;
    if n<>1 then raise exception 'foreign fixture lost: %',t; end if;
  end loop;
end
$test$;
rollback;
