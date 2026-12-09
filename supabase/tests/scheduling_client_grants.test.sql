-- Disposable PostgreSQL only. Verify effective grants without running destructive commands.
begin;
do $grants$
declare
  target text;
  privilege text;
begin
  foreach target in array array['public.scheduled_transactions', 'public.payment_reminder_events', 'public.payment_reminder_preferences'] loop
    foreach privilege in array array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER', 'MAINTAIN'] loop
      if has_table_privilege('anon', target, privilege) then
        raise exception 'Unexpected anonymous grant: % %', target, privilege;
      end if;
      if has_table_privilege('authenticated', target, privilege)
         is distinct from (privilege in ('SELECT', 'INSERT', 'UPDATE', 'DELETE')) then
        raise exception 'Unexpected authenticated grant: % %', target, privilege;
      end if;
      if not has_table_privilege('service_role', target, privilege) then
        raise exception 'Missing service grant: % %', target, privilege;
      end if;
    end loop;
  end loop;
end
$grants$;

set local request.jwt.claims = '{"role":"service_role"}';
insert into auth.users(id,email_confirmed_at) values
 ('00000000-0000-4000-8000-000000009801', now()), ('00000000-0000-4000-8000-000000009802', now());
insert into public.movo_manual_plan_grants(user_id,tier,expires_at,reason)
select id,'pro_plus', now()+interval '1 day','synthetic scheduling ACL regression' from auth.users
where id in ('00000000-0000-4000-8000-000000009801','00000000-0000-4000-8000-000000009802');
insert into public.financial_accounts(id,user_id,name,account_type,opening_balance) values
 ('10000000-0000-4000-8000-000000009801','00000000-0000-4000-8000-000000009801','Synthetic checking A','bank',100),
 ('10000000-0000-4000-8000-000000009802','00000000-0000-4000-8000-000000009802','Synthetic checking B','bank',100);

set local role authenticated;
do $isolation$
declare
  a constant uuid := '00000000-0000-4000-8000-000000009801';
  b constant uuid := '00000000-0000-4000-8000-000000009802';
  owner_id uuid;
  target text;
  affected integer;
begin
  foreach owner_id in array array[a,b] loop
    perform set_config('request.jwt.claim.sub',owner_id::text,true);
    perform set_config('request.jwt.claims',jsonb_build_object('sub',owner_id,'role','authenticated')::text,true);
    insert into public.scheduled_transactions(user_id,title,transaction_type,amount,account_id,scheduled_for)
      select owner_id,'Synthetic scheduled payment','expense',10,id,current_date
      from public.financial_accounts where user_id=owner_id;
    insert into public.payment_reminder_events(user_id,source_type,source_id,occurrence_date)
      values (owner_id,'scheduled','synthetic-reference',current_date);
    insert into public.payment_reminder_preferences(user_id) values (owner_id);
  end loop;

  perform set_config('request.jwt.claim.sub',a::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',a,'role','authenticated')::text,true);
  foreach target in array array['scheduled_transactions','payment_reminder_events','payment_reminder_preferences'] loop
    execute format('select count(*) from public.%I where user_id in ($1,$2)',target) into affected using a,b;
    if affected <> 1 then raise exception 'Wrong owner visibility: %', target; end if;
    execute format('update public.%I set user_id=user_id where user_id in ($1,$2)',target) using a,b;
    get diagnostics affected = row_count;
    if affected <> 1 then raise exception 'Wrong owner update scope: %', target; end if;
    execute format('delete from public.%I where user_id in ($1,$2)',target) using a,b;
    get diagnostics affected = row_count;
    if affected <> 1 then raise exception 'Wrong owner delete scope: %', target; end if;
  end loop;
end
$isolation$;
reset role;

do $preservation$
declare
  target text;
  preserved integer;
begin
  foreach target in array array['scheduled_transactions','payment_reminder_events','payment_reminder_preferences'] loop
    execute format('select count(*) from public.%I where user_id=$1',target) into preserved
      using '00000000-0000-4000-8000-000000009802'::uuid;
    if preserved <> 1 then raise exception 'Other owner fixture lost: %', target; end if;
  end loop;
end
$preservation$;
rollback;
