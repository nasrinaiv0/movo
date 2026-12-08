begin;
insert into auth.users(id, email_confirmed_at) values
  ('00000000-0000-4000-8000-00000000cd01', now()),
  ('00000000-0000-4000-8000-00000000cd02', now());

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-00000000cd01';
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"00000000-0000-4000-8000-00000000cd01"}', true);
insert into public.movo_ai_financial_consent (user_id) values ('00000000-0000-4000-8000-00000000cd01')
  on conflict (user_id) do nothing;
insert into public.movo_ai_financial_consent (user_id) values ('00000000-0000-4000-8000-00000000cd01')
  on conflict (user_id) do nothing;

do $$ begin
  if (select count(*) from public.movo_ai_financial_consent) <> 1 then raise exception 'Owner grant was not saved exactly once'; end if;
  begin
    insert into public.movo_ai_financial_consent (user_id) values ('00000000-0000-4000-8000-00000000cd02');
    raise exception 'Grant for another account was accepted';
  exception when insufficient_privilege then null; end;
end $$;

set local request.jwt.claim.sub = '00000000-0000-4000-8000-00000000cd02';
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"00000000-0000-4000-8000-00000000cd02"}', true);
do $$ begin
  if exists(select 1 from public.movo_ai_financial_consent) then raise exception 'Other account consent was visible'; end if;
  delete from public.movo_ai_financial_consent where user_id = '00000000-0000-4000-8000-00000000cd01';
  if found then raise exception 'Other account consent was removed'; end if;
end $$;

set local request.jwt.claim.sub = '00000000-0000-4000-8000-00000000cd01';
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"00000000-0000-4000-8000-00000000cd01"}', true);
do $$ begin
  delete from public.movo_ai_financial_consent where user_id = '00000000-0000-4000-8000-00000000cd01';
  if not found or exists(select 1 from public.movo_ai_financial_consent) then raise exception 'Owner could not revoke consent'; end if;
end $$;

reset role;
set local role anon;
do $$ begin
  begin
    perform 1 from public.movo_ai_financial_consent;
    raise exception 'Anonymous consent access was allowed';
  exception when insufficient_privilege then null; end;
end $$;
rollback;
