-- Synthetic fixtures ONLY, in the existing generated disposable CI database.
begin;
insert into auth.users(id,email_confirmed_at,created_at) values
 ('00000000-0000-4000-8000-000000009951',now(),now()),
 ('00000000-0000-4000-8000-000000009952',now(),now());
insert into public.movo_manual_plan_grants(user_id,tier,expires_at,reason)
select id,'pro_plus',now()+interval '1 day','fictional ACL follow-up'
from auth.users where id in ('00000000-0000-4000-8000-000000009951','00000000-0000-4000-8000-000000009952');
do $test$
declare
  a constant uuid := '00000000-0000-4000-8000-000000009951';
  b constant uuid := '00000000-0000-4000-8000-000000009952';
  bank_a constant uuid := '10000000-0000-4000-8000-000000009951';
  bank_b constant uuid := '10000000-0000-4000-8000-000000009952';
  bank_a2 constant uuid := '20000000-0000-4000-8000-000000009951';
  owner_id uuid; bank_id uuid; t text; p text; n integer;
  tables constant text[] := array['payment_reminder_events','payment_reminder_preferences','scheduled_transactions'];
  maintenance constant text[] := array['accounting_postings','bill_occurrences','bill_payments','budgets','financial_accounts','goal_allocations','loan_events','movo_ai_conversations','movo_ai_messages','profiles','receivable_events','transactions'];
begin
  foreach t in array tables loop
    foreach p in array array['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER','MAINTAIN'] loop
      if has_table_privilege('anon',format('public.%I',t),p)
        or has_table_privilege('authenticated',format('public.%I',t),p)
           is distinct from (p in ('SELECT','INSERT','UPDATE','DELETE')) then
        raise exception 'Client ACL regression: % %',t,p;
      end if;
    end loop;
  end loop;
  foreach t in array maintenance loop
    if has_table_privilege('authenticated',format('public.%I',t),'MAINTAIN') then raise exception 'Maintenance regression: %',t; end if;
  end loop;
  foreach owner_id in array array[a,b] loop
    bank_id := case when owner_id=a then bank_a else bank_b end;
    perform set_config('request.jwt.claim.sub',owner_id::text,true);
    perform set_config('request.jwt.claims',jsonb_build_object('sub',owner_id,'role','authenticated')::text,true);
    set local role authenticated;
    -- Establish the actual plan prerequisite before exercising owner isolation.
    if (public.movo_plan_status(owner_id)->>'tier') is distinct from 'pro_plus' then
      raise exception 'Synthetic owner lacks required scheduling entitlement';
    end if;
    insert into public.financial_accounts(id,user_id,name,account_type,currency,opening_balance)
      values(bank_id,owner_id,'Fictional account','bank','PHP',100);
    if owner_id=a then
      insert into public.financial_accounts(id,user_id,name,account_type,currency,opening_balance)
        values(bank_a2,a,'Second fictional account','bank','PHP',0);
    end if;
    insert into public.payment_reminder_preferences(user_id) values(owner_id);
    insert into public.payment_reminder_events(user_id,source_type,source_id,occurrence_date)
      values(owner_id,'bill','fictional-source',current_date);
    insert into public.scheduled_transactions(user_id,title,transaction_type,amount,currency,account_id,scheduled_for)
      values(owner_id,'Fictional expense','expense',10,'PHP',bank_id,current_date);
    reset role;
  end loop;
  perform set_config('request.jwt.claim.sub',a::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',a,'role','authenticated')::text,true);
  set local role authenticated;
  foreach t in array tables loop
    execute format('select count(*) from public.%I where user_id=$1',t) into n using a;
    if n<>1 then raise exception 'Own read unavailable: %',t; end if;
    execute format('update public.%I set user_id=user_id where user_id=$1',t) using a;
    get diagnostics n=row_count;
    if n<>1 then raise exception 'Own update unavailable: %',t; end if;
    execute format('select count(*) from public.%I where user_id=$1',t) into n using b;
    if n<>0 then raise exception 'Cross-owner read: %',t; end if;
    execute format('update public.%I set user_id=user_id where user_id=$1',t) using b;
    get diagnostics n=row_count;
    if n<>0 then raise exception 'Cross-owner update: %',t; end if;
    execute format('delete from public.%I where user_id=$1',t) using b;
    get diagnostics n=row_count;
    if n<>0 then raise exception 'Cross-owner delete: %',t; end if;
    begin
      execute format('update public.%I set user_id=$1 where user_id=$2',t) using b,a;
      raise exception 'Owner reassignment unexpectedly accepted: %',t;
    exception when insufficient_privilege then null; end;
    begin
      execute format('truncate table public.%I cascade',t);
      raise exception 'Authenticated truncate accepted: %',t;
    exception when insufficient_privilege then null; end;
  end loop;
  begin
    insert into public.scheduled_transactions(user_id,title,transaction_type,amount,currency,account_id,scheduled_for)
      values(a,'Foreign source','expense',10,'PHP',bank_b,current_date);
    raise exception 'Foreign source accepted';
  exception when foreign_key_violation then null; end;
  begin
    insert into public.scheduled_transactions(user_id,title,transaction_type,amount,currency,account_id,transfer_to_account_id,scheduled_for)
      values(a,'Foreign destination','transfer',10,'PHP',bank_a,bank_b,current_date);
    raise exception 'Foreign destination accepted';
  exception when foreign_key_violation then null; end;
  begin
    insert into public.scheduled_transactions(user_id,title,transaction_type,amount,currency,account_id,scheduled_for)
      values(b,'Foreign owner','expense',10,'PHP',bank_b,current_date);
    raise exception 'Cross-owner insert accepted';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.payment_reminder_events(user_id,source_type,source_id,occurrence_date)
      values(b,'bill','another-fictional-source',current_date);
    raise exception 'Cross-owner reminder insert accepted';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.payment_reminder_preferences(user_id) values(b);
    raise exception 'Cross-owner preferences insert accepted';
  exception when insufficient_privilege then null; end;
  insert into public.scheduled_transactions(user_id,title,transaction_type,amount,currency,account_id,transfer_to_account_id,scheduled_for)
    values(a,'Own transfer','transfer',10,'PHP',bank_a,bank_a2,current_date);
  foreach t in array tables loop
    execute format('delete from public.%I where user_id=$1',t) using a;
    get diagnostics n=row_count;
    if n<>(case when t='scheduled_transactions' then 2 else 1 end) then raise exception 'Own delete unavailable: %',t; end if;
  end loop;
  reset role;
  perform set_config('request.jwt.claim.sub','',true);
  perform set_config('request.jwt.claims','{"role":"anon"}',true);
  set local role anon;
  foreach t in array tables loop
    begin
      execute format('select count(*) from public.%I',t) into n;
      raise exception 'Anonymous select accepted: %',t;
    exception when insufficient_privilege then null; end;
    begin
      execute format('truncate table public.%I cascade',t);
      raise exception 'Anonymous truncate accepted: %',t;
    exception when insufficient_privilege then null; end;
  end loop;
  reset role;
  foreach t in array tables loop
    execute format('select count(*) from public.%I where user_id=$1',t) into n using b;
    if n<>1 then raise exception 'Other owner fixture changed: %',t; end if;
  end loop;
  -- Scheduling and reminder CRUD cannot create financial postings.
  if exists(select 1 from public.transactions where user_id in (a,b))
     or exists(select 1 from public.accounting_postings where user_id in (a,b)) then
    raise exception 'Reminder or schedule operation created a ledger entry';
  end if;
end
$test$;
rollback;
