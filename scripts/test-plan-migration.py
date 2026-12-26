"""Run only against an isolated local PostgreSQL server, never a customer database.
Usage: PGPORT=55432 python3 scripts/test-plan-migration.py
Creates a disposable database with auth/storage and finance ownership fixtures,
then executes the real entitlement migration and adversarial SQL assertions.
"""
import os
import re
import subprocess
from concurrent.futures import ThreadPoolExecutor
from threading import Barrier
from pathlib import Path

root = Path(__file__).resolve().parents[1]
env = {**os.environ, 'PGHOST': '127.0.0.1', 'PGPORT': os.environ.get('PGPORT', '55432'), 'PGDATABASE': 'movo_plans_isolated_' + str(os.getpid())}
subprocess.run(['createdb', '-h', env['PGHOST'], '-p', env['PGPORT'], env['PGDATABASE']], check=True)

def sql(content):
    subprocess.run(['psql', '-X', '-v', 'ON_ERROR_STOP=1'], input=content, text=True, env=env, check=True)

sql("""
do $$ begin
  if not exists(select 1 from pg_roles where rolname='anon') then create role anon; end if;
  if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated; end if;
  if not exists(select 1 from pg_roles where rolname='service_role') then create role service_role bypassrls; end if;
end $$;
create schema auth; create schema storage;
create extension pgcrypto;
create table auth.users(id uuid primary key, email_confirmed_at timestamptz, phone_confirmed_at timestamptz);
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
create function auth.jwt() returns jsonb language sql stable as $$select jsonb_build_object('role',current_setting('request.jwt.claim.role',true))$$;
grant usage on schema auth, public, storage to authenticated, anon, service_role;
create table storage.buckets(id text primary key, public boolean);
create table storage.objects(id uuid default gen_random_uuid(), bucket_id text, owner_id text);
alter table storage.objects enable row level security;
grant all on storage.objects to authenticated;
grant select on storage.objects to anon;
create policy original_owner_access on storage.objects for all to authenticated using(owner_id=auth.uid()::text) with check(owner_id=auth.uid()::text);
insert into storage.buckets values ('premium-stickers',true);
""")
migration = (root/'supabase/migrations/20261107070000_movo_plans_trials_referrals.sql').read_text()
tables = re.search(r'foreach t in array array\[(.*?)\] loop', migration, re.S).group(1)
for table in re.findall(r"'([^']+)'", tables):
    sql(f"""create table public.{table}(id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade, source text);
      alter table public.{table} enable row level security; grant all on public.{table} to authenticated;
      create policy own on public.{table} for all to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());""")
store = (root/'supabase/migrations/20261105152530_movo_store_entitlements.sql').read_text().split('-- Remove the writable public schema')[0]
sql(store)
sql("insert into auth.users values ('00000000-0000-0000-0000-000000000001',now(),null); insert into public.financial_accounts(user_id) values('00000000-0000-0000-0000-000000000001');")
sql(migration)
sql((root/'supabase/tests/plan_access.test.sql').read_text())
sql((root/'supabase/tests/first_time_trial.test.sql').read_text())
sql((root/'supabase/migrations/20261108230330_owner_manual_plan_grants.sql').read_text())
sql((root/'supabase/tests/manual_plan_grants.test.sql').read_text())
sql("alter table auth.users add column created_at timestamptz not null default now();")
sql((root/'supabase/migrations/20261109153000_verified_referral_points.sql').read_text())
sql((root/'supabase/tests/referral_points.test.sql').read_text())
# Older fixtures predate the IAP identities. Normalize these synthetic rows before validating the real migration.
sql("""
update public.movo_store_entitlements set original_transaction_id=store_subscription_key where platform='apple';
update public.movo_store_entitlements set purchase_token_hash=encode(sha256(convert_to(store_subscription_key,'UTF8')),'hex'),
  store_subscription_key=encode(sha256(convert_to(store_subscription_key,'UTF8')),'hex') where platform='google';
""")
sql((root/'supabase/migrations/20261109160000_iap_integrity.sql').read_text())
sql((root/'supabase/migrations/20261113000000_google_play_test_purchase_isolation.sql').read_text())
sql(next((root/'supabase/migrations').glob('*_movo_referral_plan_rewards.sql')).read_text())
sql((root/'supabase/tests/referral_plan_rewards.test.sql').read_text())
sql((root/'supabase/migrations/20261130140000_movo_referral_reward_codes.sql').read_text())
sql((root/'supabase/tests/referral_reward_codes.test.sql').read_text())
# Minimal isolated fixture of the previously deployed account-erasure contract.
sql("""create table public.movo_account_erasure_requests(user_id uuid primary key references auth.users(id) on delete cascade,requested_at timestamptz not null default now());
alter table public.movo_account_erasure_requests enable row level security;
grant select,insert on public.movo_account_erasure_requests to service_role;""")
sql((root/'supabase/migrations/20261201003000_movo_referral_withdrawals.sql').read_text())
sql((root/'supabase/tests/referral_withdrawals.test.sql').read_text())
sql((root/'supabase/migrations/20261201130000_movo_referral_redemption_erasure_guard.sql').read_text())
sql((root/'supabase/tests/referral_erasure_guard.test.sql').read_text())
sql((root/'supabase/migrations/20261222010000_movo_referral_one_award_per_device.sql').read_text())
sql((root/'supabase/tests/referral_device_limit.test.sql').read_text())
# Two genuinely separate PostgreSQL connections for each contested operation.
# The barrier aligns submissions; the shared advisory lock decides the winner.
users = ['00000000-0000-0000-0000-00000000071' + str(i) for i in range(1,4)]
for uid in users:
    sql(f"""insert into auth.users(id,email_confirmed_at,created_at) values ('{uid}',now(),now());
    insert into public.movo_withdrawal_eligibility(user_id,country,verified_by,expires_at)
      values ('{uid}','PH','00000000-0000-0000-0000-000000000702',now()+interval '1 day');
    insert into public.movo_reward_code_claims(code_id,user_id,points)
      select id,'{uid}',750 from public.movo_reward_codes where code_hash in (repeat('d',64),repeat('e',64));""")

def contend(commands):
    barrier = Barrier(len(commands))
    def run(stmt):
        barrier.wait(timeout=10)
        return subprocess.run(['psql','-X','-v','ON_ERROR_STOP=1','-At','-c',
            "set role service_role; select set_config('request.jwt.claim.role','service_role',false); set statement_timeout='15s'; "+stmt],
            env=env,capture_output=True,text=True,timeout=25)
    with ThreadPoolExecutor(max_workers=len(commands)) as pool:
        return list(pool.map(run,commands))

def request(uid, n):
    return f"select public.movo_request_referral_withdrawal('{uid}','00000000-0000-4000-8000-{n:012d}',1000,repeat('x',80),repeat('f',64));"

def verify_pair(results, allowed):
    assert sorted(r.returncode == 0 for r in results) == [False,True], [(r.returncode,r.stderr) for r in results]
    assert any(reason in next(r.stderr for r in results if r.returncode != 0) for reason in allowed), [(r.returncode,r.stderr) for r in results]

verify_pair(contend([request(users[0],711), request(users[0],712)]),['withdrawal_pending'])
verify_pair(contend([request(users[1],713),f"select public.movo_redeem_referral_points('{users[1]}',1,'pro_plus','00000000-0000-4000-8000-000000000714');"]),['not_enough_points'])
verify_pair(contend([request(users[2],715),f"insert into public.movo_account_erasure_requests(user_id) values('{users[2]}');"]),['account_erasure_pending','withdrawal_pending'])
sql(f"""do $race$ begin
 if (select count(*) from public.movo_referral_withdrawals where user_id='{users[0]}')<>1
 or public.movo_referral_points_balance('{users[0]}')<>500 then raise exception 'duplicate withdrawal race invariant'; end if;
 if public.movo_referral_points_balance('{users[1]}') not in (500,750) then raise exception 'plan race balance invariant'; end if;
 if (select count(*) from public.movo_referral_withdrawals where user_id='{users[2]}')+
    (select count(*) from public.movo_account_erasure_requests where user_id='{users[2]}')<>1 then raise exception 'erasure race invariant'; end if;
end $race$;""")
# Different codes submitted concurrently for one account: one award only.
code_user='00000000-0000-0000-0000-000000000719'
sql(f"""insert into auth.users(id,email_confirmed_at,created_at) values ('{code_user}',now(),now());
insert into public.movo_reward_codes(code_hash,points,max_claims) values (repeat('1',64),100,5),(repeat('2',64),100,5);""")
results=contend([f"select public.movo_claim_reward_code('{code_user}',repeat('{code}',64));" for code in ['1','2']])
assert all(r.returncode==0 for r in results),[(r.returncode,r.stderr) for r in results]
assert sum('referral_code_already_used' in r.stdout for r in results)==1, [r.stdout for r in results]
sql(f"""do $code_race$ begin
 if public.movo_referral_points_balance('{code_user}')<>100 or
 (select count(*) from public.movo_reward_code_claims where user_id='{code_user}')<>1 then raise exception 'single code race invariant'; end if;
end $code_race$;""")
# Two new accounts, invited by different people, finish on one phone at the same moment: one signup earns points.
pairs=[('00000000-0000-4000-8000-00000000d1%02d'%n,'00000000-0000-4000-8000-00000000d2%02d'%n,'%064x'%(0xd000+n)) for n in (1,2)]
for sharer,joined,digest in pairs:
    sql(f"""insert into auth.users(id,email_confirmed_at,created_at) values ('{sharer}',now(),now()),('{joined}',now(),now());
    select set_config('request.jwt.claim.role','service_role',false); set role service_role;
    select public.movo_claim_referral_code('{joined}',public.movo_referral_points_status('{sharer}')->>'referralCode');
    select public.movo_issue_referral_challenge('{joined}','{digest}');""")
results=contend([f"select public.movo_record_native_referral('{joined}',(select id from public.movo_referral_challenges where challenge_hash='{digest}'),'{digest}','ios',encode(sha256('{joined}'::bytea),'hex'),repeat('d3',32));"
    for _,joined,digest in pairs])
assert all(r.returncode==0 for r in results),[(r.returncode,r.stderr) for r in results]
assert sorted('"awarded": true' in r.stdout for r in results)==[False,True],[r.stdout for r in results]
sql(f"""do $device_race$ begin
 if (select sum(public.movo_referral_points_balance(id)) from auth.users where id in ({','.join("'"+u+"'" for p in pairs for u in p[:2])}))<>25
 then raise exception 'one device race invariant'; end if;
end $device_race$;""")
# The shared points lock must linearize erasure against a plan redemption.
race_user='00000000-0000-4000-8000-000000009821'
race_request='00000000-0000-4000-8000-000000009822'
sql(f"""insert into auth.users(id,email_confirmed_at,created_at) values ('{race_user}',now(),now());
insert into public.movo_reward_codes(code_hash,points,max_claims) values (repeat('b9',32),750,1);
select set_config('request.jwt.claim.role','service_role',false);
set role service_role;
select public.movo_claim_reward_code('{race_user}',repeat('b9',32)); reset role;""")
result=contend([f"select public.movo_redeem_referral_points('{race_user}',1,'pro_plus','{race_request}');",
                f"insert into public.movo_account_erasure_requests(user_id) values('{race_user}');"])
if result[1].returncode != 0 or (result[0].returncode != 0 and 'account_erasure_pending' not in result[0].stderr):
    raise RuntimeError('unexpected redemption/erasure race outcome: '+str([(r.returncode,r.stderr) for r in result]))
expected_redemptions = int(result[0].returncode == 0)
sql(f"""do $redemption_erasure_race$ begin
 if (select count(*) from public.movo_referral_point_redemptions where user_id='{race_user}') <> {expected_redemptions}
 or not exists(select 1 from public.movo_account_erasure_requests where user_id='{race_user}')
 or public.movo_referral_points_balance('{race_user}') <> {750-750*expected_redemptions}
 then raise exception 'redemption/erasure race accounting invariant'; end if;
end $redemption_erasure_race$;""")
retry=contend([f"select public.movo_redeem_referral_points('{race_user}',1,'pro_plus','{race_request}');"])[0]
if retry.returncode == 0 or 'account_erasure_pending' not in retry.stderr:
    raise RuntimeError('post-erasure redemption replay was not rejected')
print('PASS: redemption/erasure concurrency and post-erasure replay')
print('PASS: one-time referral code concurrency')
print('PASS: one referral award per device, including two accounts at once')
print('PASS: three real concurrent PostgreSQL withdrawal/plan/erasure contests')
print('PASS: plan migrations, referral points, rewards codes, withdrawals and adversarial SQL checks in isolated PostgreSQL')
