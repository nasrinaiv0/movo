"""Run production migration SQL and privileged finance-RPC isolation tests against
an ephemeral *local* Postgres database. No Supabase project or remote host used.

Only GitHub Actions with the disposable PostgreSQL service container are allowed.
Local host installations and remote databases are deliberately rejected to prevent
accidental cluster-global role creation outside a disposable test environment.

CI:
  MOVO_TEST_PGHOST=127.0.0.1 MOVO_TEST_PGUSER=postgres PGPASSWORD=<local CI only>
  MOVO_TEST_PG_CONTAINER=<disposable service container ID> GITHUB_ACTIONS=true
  python3 scripts/test-finance-rpc-isolation-local.py

Only loopback and the standard Unix socket are accepted, even if PGHOST is
accidentally set to a production database elsewhere.
"""
import os
import subprocess
import sys
import uuid
from pathlib import Path
from security.historical_migration_equivalence import verify_equivalence

ROOT = Path(__file__).resolve().parents[1]
HOST = os.environ.get("MOVO_TEST_PGHOST", "/var/run/postgresql")
PORT = os.environ.get("MOVO_TEST_PGPORT", "5432")
USER = os.environ.get("MOVO_TEST_PGUSER", os.environ.get("USER", "postgres"))
# Creates cluster-global mock auth roles: never allow execution against a developer's
# ordinary local PostgreSQL cluster, even if its hostname is loopback.
if os.environ.get("GITHUB_ACTIONS") != "true" or not os.environ.get("MOVO_TEST_PG_CONTAINER", "").strip():
    sys.exit("Unsafe test target: requires a disposable GitHub Actions PostgreSQL service container")
if HOST not in {"/var/run/postgresql", "127.0.0.1", "localhost", "::1"}:
    sys.exit("Unsafe database host: only disposable localhost PostgreSQL is allowed")
if not PORT.isdigit() or not 1 <= int(PORT) <= 65535:
    sys.exit("Invalid local PostgreSQL port")
RUN_ID = uuid.uuid4().hex[:14]
DATABASE = "movo_security_test_" + RUN_ID
RESTORE_DATABASE = "movo_rollback_test_" + RUN_ID
CONN = ["-h", HOST, "-p", PORT, "-U", USER]
ENV = {**os.environ, "PGHOST": HOST, "PGPORT": PORT, "PGUSER": USER, "PGCONNECT_TIMEOUT": "5"}
# The chosen target is created by this process; no user-defined database is
# accepted and errors do not cause an automatic retry against another host.


def command(executable, *args, stdin=None):
    result = subprocess.run(
        [executable, *args],
        input=stdin, text=True, capture_output=True, env=ENV,
        timeout=60,
    )
    if result.returncode:
        print((result.stdout + "\n" + result.stderr)[-3500:], file=sys.stderr)
        raise RuntimeError(f"{executable} failed with exit {result.returncode}")
    return result


def sql(sql_text, title, database=DATABASE):
    if database not in {DATABASE, RESTORE_DATABASE, RESTORE_DATABASE + "_reference"}:
        raise RuntimeError("Safety guard: only generated disposable databases are allowed")
    command("psql", *CONN, "-X", "-v", "ON_ERROR_STOP=1", "-d", database, stdin=sql_text)
    print("PASS", title, flush=True)


def snapshot_bytes():
    # No persistent CI artifact; never connect to or back up any remote database.
    proc = subprocess.run(
        ["pg_dump", *CONN, "-Fc", "--no-owner", "-d", DATABASE],
        capture_output=True, env=ENV, timeout=120,
    )
    if proc.returncode or not proc.stdout:
        raise RuntimeError("Disposable pre-upgrade snapshot failed: " + proc.stderr.decode(errors="replace")[-1000:])
    return proc.stdout


def restore_into_generated_test_database(snapshot, database):
    if database not in {DATABASE, RESTORE_DATABASE} or not snapshot:
        raise RuntimeError("Refusing to restore outside generated isolated test database")
    proc = subprocess.run(
        ["pg_restore", *CONN, "--exit-on-error", "--no-owner", "-d", database],
        input=snapshot, capture_output=True, env=ENV, timeout=120,
    )
    if proc.returncode:
        raise RuntimeError("Isolated snapshot restore failed: " + proc.stderr.decode(errors="replace")[-1800:])


def verify_disposable_rollback(snapshot):
    command("createdb", *CONN, RESTORE_DATABASE)
    restore_into_generated_test_database(snapshot, RESTORE_DATABASE)
    sql((ROOT / "supabase/tests/pr274_snapshot_restore_check.sql").read_text(),
        "snapshot restore preserved old schema, billing queue and finance data", RESTORE_DATABASE)



BOOTSTRAP = r"""
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='service_role') THEN CREATE ROLE service_role BYPASSRLS; END IF;
END $$;
CREATE SCHEMA auth; CREATE SCHEMA storage;
-- Match the hosted postgres role's effective public-schema default ACLs.
-- Without these, the original service/ledger denial regression falsely passes.
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON FUNCTIONS TO anon, authenticated, service_role;
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE TABLE auth.users (
  id uuid PRIMARY KEY,
  email text,
  raw_user_meta_data jsonb DEFAULT '{}'::jsonb,
  email_confirmed_at timestamptz,
  phone_confirmed_at timestamptz,
  is_anonymous boolean NOT NULL DEFAULT false,
  last_sign_in_at timestamptz,
  created_at timestamptz DEFAULT now()
);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
$$;
CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$
  SELECT coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb,'{}'::jsonb)
$$;
-- This is an inert local stub only. Hosted Supabase has the real RLS helper;
-- the migration revokes its privileges and never calls it.
CREATE FUNCTION public.rls_auto_enable() RETURNS void LANGUAGE plpgsql AS $$ BEGIN NULL; END $$;
CREATE TABLE storage.buckets(
  id text PRIMARY KEY, name text, public boolean DEFAULT false,
  file_size_limit bigint, allowed_mime_types text[]
);
CREATE TABLE storage.objects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), bucket_id text REFERENCES storage.buckets(id),
  name text, owner_id text
);
CREATE FUNCTION storage.foldername(name text) RETURNS text[] LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN name IS NULL THEN ARRAY[]::text[]
    ELSE string_to_array(regexp_replace(name,'/[^/]*$',''),'/') END
$$;
GRANT USAGE ON SCHEMA auth, public, storage TO authenticated, anon, service_role;
-- Match the hosted service's existing column grants. Broad mock SELECT hid
-- the workspace RPC's missing is_anonymous dependency in production.
GRANT SELECT (id, created_at, last_sign_in_at, email_confirmed_at, phone_confirmed_at)
  ON auth.users TO service_role;
GRANT ALL ON storage.buckets, storage.objects TO authenticated, service_role;
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
"""



def verify_atomic_loan_concurrency():
    from concurrent.futures import ThreadPoolExecutor
    from threading import Barrier
    owner = "00000000-0000-0000-0000-00000000d201"
    bank = "10000000-0000-0000-0000-00000000d201"
    request = "50000000-0000-0000-0000-00000000d201"
    sql(f"""
      select set_config('request.jwt.claims','{{"role":"service_role"}}',false);
      insert into auth.users(id,email_confirmed_at) values ('{owner}',now());
      insert into public.movo_manual_plan_grants(user_id,tier,expires_at,reason) values ('{owner}','pro',now()+interval '1 day','isolated concurrent test');
      insert into public.financial_accounts(id,user_id,name,account_type,currency,opening_balance)
      values ('{bank}','{owner}','Concurrent synthetic bank','bank','PHP',1000);
    """, "seed concurrent synthetic loan owner")
    gate = Barrier(2, timeout=10)
    def worker():
        gate.wait()
        result = command("psql", *CONN, "-X", "-Atq", "-v", "ON_ERROR_STOP=1", "-d", DATABASE, stdin=f"""
          begin;
          set local role authenticated;
          set local request.jwt.claims = '{{"role":"authenticated"}}';
          set local request.jwt.claim.sub = '{owner}';
          select (public.create_loan_atomic('{request}','{owner}','Concurrent debt','debt',500,'PHP',true,'{bank}',null,null,0,'[]',null,null)).id;
          select pg_sleep(0.5);
          commit;
        """)
        return result.stdout.strip()
    with ThreadPoolExecutor(max_workers=2) as executor:
        futures = [executor.submit(worker) for _ in range(2)]
        ids = [future.result(timeout=65) for future in futures]
    if not ids[0] or ids[0] != ids[1]:
        raise RuntimeError("Concurrent identical requests did not return the same liability")
    sql(f"""
      do $race$ begin
        if (select count(*) from public.financial_loans where user_id='{owner}') <> 1
          or (select count(*) from public.loan_creation_requests where user_id='{owner}') <> 1
          or (select count(*) from public.loan_events where user_id='{owner}') <> 1
          or (select count(*) from public.accounting_postings where user_id='{owner}') <> 1
          or (select sum(signed_amount) from public.accounting_postings where account_id='{bank}') is distinct from 500
          or (select outstanding_principal from public.financial_loans where user_id='{owner}') is distinct from 500
        then raise exception 'concurrent loan duplicated or incomplete'; end if;
      end $race$;
    """, "two independent authenticated SQL sessions: exactly one disbursement")


def verify_scheduled_log_concurrency():
    from concurrent.futures import ThreadPoolExecutor
    from threading import Barrier
    owner = "00000000-0000-0000-0000-00000000e901"
    account_a = "10000000-0000-0000-0000-00000000e901"
    account_b = "10000000-0000-0000-0000-00000000e902"
    schedule = "40000000-0000-0000-0000-00000000e901"
    sql(f"""
      set request.jwt.claims = '{{"role":"service_role"}}';
      insert into auth.users(id) values ('{owner}');
      insert into public.movo_manual_plan_grants(user_id,tier,expires_at,reason)
        values ('{owner}','pro_plus',now()+interval '1 day','isolated scheduled log race');
      insert into public.financial_accounts(id,user_id,name,account_type) values
        ('{account_a}','{owner}','Race bank A','bank'), ('{account_b}','{owner}','Race bank B','bank');
      insert into public.scheduled_transactions(id,user_id,title,transaction_type,amount,account_id,scheduled_for,frequency)
        values ('{schedule}','{owner}','Scheduled expense','expense',25,'{account_a}','2027-01-31','monthly');
    """, "seed concurrent synthetic scheduled expense")
    start = Barrier(2, timeout=10)

    def worker(account):
        start.wait()
        command("psql", *CONN, "-X", "-Atq", "-v", "ON_ERROR_STOP=1", "-d", DATABASE, stdin=f"""
          begin;
          set local role authenticated;
          set local request.jwt.claims = '{{"role":"authenticated","sub":"{owner}"}}';
          set local request.jwt.claim.sub = '{owner}';
          do $$ begin
            perform public.apply_movo_scheduled_log_operation(gen_random_uuid(),'transactions','create',gen_random_uuid(),
              jsonb_build_object('schedule_id','{schedule}','account_id','{account}', 'transaction_type','expense',
                'amount',25,'currency','PHP','merchant','Scheduled expense','occurred_at',clock_timestamp(),
                'external_reference','movo-schedule:{schedule}:2027-01-31'),null,0);
            perform pg_sleep(0.5);
          exception when unique_violation then
            if sqlerrm <> 'schedule_occurrence_already_logged' then raise; end if;
          end $$;
          commit;
        """)

    with ThreadPoolExecutor(max_workers=2) as executor:
        futures = [executor.submit(worker, account) for account in (account_a, account_b)]
        for future in futures:
            future.result(timeout=65)
    sql(f"""
      do $$ begin
        if (select count(*) from public.transactions where schedule_id='{schedule}') <> 1
           or (select count(*) from public.movo_sync_operations where user_id='{owner}') <> 1
           or not exists (select 1 from public.scheduled_transactions s join public.transactions t on t.id=s.last_transaction_id
                           where s.id='{schedule}' and t.schedule_id=s.id and s.scheduled_for='2027-02-28')
        then raise exception 'concurrent scheduled logs duplicated or partially committed'; end if;
      end $$;
    """, "two independent authenticated SQL sessions: one scheduled ledger row and one advance")


def verify_friend_import_concurrency():
    from concurrent.futures import ThreadPoolExecutor
    from threading import Barrier
    sender = "00000000-0000-0000-0000-00000000f301"
    owner = "00000000-0000-0000-0000-00000000f302"
    bank = "10000000-0000-0000-0000-00000000f302"
    connection = "20000000-0000-0000-0000-00000000f302"
    message = "30000000-0000-0000-0000-00000000f302"
    sql(f"""
      select set_config('request.jwt.claims','{{"role":"service_role"}}',false);
      insert into auth.users(id,email_confirmed_at) values ('{sender}',now()),('{owner}',now());
      insert into public.movo_manual_plan_grants(user_id,tier,expires_at,reason) values ('{owner}','pro',now()+interval '1 day','isolated concurrent import');
      insert into public.financial_accounts(id,user_id,name,account_type,currency,opening_balance) values ('{bank}','{owner}','Synthetic bank','bank','PHP',1000);
      insert into public.movo_friend_connections(id,member_low,member_high,name_low,name_high) values ('{connection}','{sender}','{owner}','Sender','Recipient');
      insert into public.movo_friend_messages(id,connection_id,sender_id,client_id,kind,body,card) values ('{message}','{connection}','{sender}',gen_random_uuid(),'transaction','','{{"type":"expense","currency":"PHP","amount":42.25,"date":"2026-11-23"}}');
      insert into public.movo_friend_transaction_decisions(message_id,recipient_id,status) values ('{message}','{owner}','accepted');
    """, "seed concurrent synthetic friend import")
    gate = Barrier(2, timeout=10)
    def worker():
        gate.wait()
        result = command("psql", *CONN, "-X", "-Atq", "-v", "ON_ERROR_STOP=1", "-d", DATABASE, stdin=f"""
          begin;
          set local role authenticated;
          set local request.jwt.claims = '{{"role":"authenticated"}}';
          set local request.jwt.claim.sub = '{owner}';
          select public.movo_import_friend_transaction('{owner}','{connection}','{message}','{bank}',null,'2026-11-23');
          select pg_sleep(0.5);
          commit;
        """)
        return result.stdout.strip()
    with ThreadPoolExecutor(max_workers=2) as executor:
        futures = [executor.submit(worker) for _ in range(2)]
        receipts = [future.result(timeout=65) for future in futures]
    if not receipts[0] or receipts[0] != receipts[1]:
        raise RuntimeError("Concurrent imports did not return the same receipt")
    sql(f"""
      do $race$ begin
        if (select count(*) from public.transactions where id='{message}' and user_id='{owner}' and amount=42.25)<>1
           or (select count(*) from public.movo_sync_operations where operation_id='{message}' and user_id='{owner}')<>1
           or (select status from public.movo_friend_transaction_decisions where message_id='{message}') is distinct from 'imported'
        then raise exception 'atomic share duplicated or incomplete'; end if;
      end $race$;
    """, "two independent authenticated SQL sessions: exactly one share import")


def verify_friend_import_revocation_races():
    """Run both ordered outcomes using separate disposable database connections."""
    from concurrent.futures import ThreadPoolExecutor
    import time
    for index, mode in enumerate(("decline_first", "import_first", "remove_first", "erasure_first", "erase_after_import"), 1):
        sender = f"00000000-0000-0000-0000-00000000e{index}01"
        owner = f"00000000-0000-0000-0000-00000000e{index}02"
        bank = f"10000000-0000-0000-0000-00000000e{index}02"
        connection = f"20000000-0000-0000-0000-00000000e{index}02"
        message = f"30000000-0000-0000-0000-00000000e{index}02"
        marker = 846000 + index
        sql(f"""
          select set_config('request.jwt.claims','{{"role":"service_role"}}',false);
          insert into auth.users(id,email_confirmed_at) values ('{sender}',now()),('{owner}',now());
          insert into public.movo_manual_plan_grants(user_id,tier,expires_at,reason) values ('{owner}','pro',now()+interval '1 day','isolated revocation');
          insert into public.financial_accounts(id,user_id,name,account_type,currency,opening_balance) values ('{bank}','{owner}','Synthetic bank','bank','PHP',1000);
          insert into public.movo_friend_connections(id,member_low,member_high,name_low,name_high) values ('{connection}','{sender}','{owner}','Sender','Recipient');
          insert into public.movo_friend_messages(id,connection_id,sender_id,client_id,kind,body,card) values ('{message}','{connection}','{sender}',gen_random_uuid(),'transaction','','{{"type":"expense","currency":"PHP","amount":42.25,"date":"2026-11-23"}}');
          insert into public.movo_friend_transaction_decisions(message_id,recipient_id,status) values ('{message}','{owner}','accepted');
        """, "seed revocation race " + mode)
        recipient = f"set local role authenticated; set local request.jwt.claims = '{{\"role\":\"authenticated\"}}'; set local request.jwt.claim.sub = '{owner}';"
        service = """set local role service_role; set local request.jwt.claims = '{"role":"service_role"}';"""
        posting = f"select public.movo_import_friend_transaction('{owner}','{connection}','{message}','{bank}',null,'2026-11-23');"
        decline = f"""select public.movo_friend_transaction_decision('{owner}','decline_share','{{"connectionId":"{connection}","messageId":"{message}"}}');"""
        remove = f"select public.movo_friends('{sender}','remove',null,null,'{connection}');"
        erase = f"insert into public.movo_account_erasure_requests(user_id) values ('{owner}');"
        finish = f"select public.movo_finish_account_erasure('{owner}');"
        blocked = f"""
          do $block$ begin
            begin
              perform public.movo_import_friend_transaction('{owner}','{connection}','{message}','{bank}',null,'2026-11-23');
              raise exception 'revoked import unexpectedly posted';
            exception when insufficient_privilege then null;
            end;
          end $block$;
        """
        if mode == "import_first":
            first, second = recipient + posting, service + decline
        elif mode == "erase_after_import":
            first, second = recipient + posting, service + erase + finish
        else:
            first = service + {"decline_first": decline, "remove_first": remove, "erasure_first": erase}[mode]
            second = recipient + blocked
        def run(statement):
            return command("psql", *CONN, "-X", "-Atq", "-v", "ON_ERROR_STOP=1", "-d", DATABASE,
                           stdin="begin; set local lock_timeout='10s'; " + statement + " commit;").stdout
        # Signal only after the first action has acquired its real database locks.
        # A held transaction advisory marker is observable from the second session.
        with ThreadPoolExecutor(max_workers=2) as executor:
            first_future = executor.submit(run, first + f" select pg_advisory_xact_lock({marker}); select pg_sleep(2);")
            deadline = time.monotonic() + 10
            while time.monotonic() < deadline:
                held = command("psql", *CONN, "-X", "-Atq", "-d", DATABASE,
                    stdin=f"select exists(select 1 from pg_locks where locktype='advisory' and classid=0 and objid={marker} and granted);").stdout.strip()
                if held == "t":
                    break
                if first_future.done():
                    first_future.result()
                    raise RuntimeError("first transaction ended before overlap: " + mode)
                time.sleep(0.05)
            else:
                raise RuntimeError("race synchronization timed out: " + mode)
            second_future = executor.submit(run, second)
            first_future.result(timeout=30)
            result = second_future.result(timeout=30)
        if mode == "import_first" and '"status": "imported"' not in result:
            raise RuntimeError("late decline changed imported receipt")
        expected = 1 if mode == "import_first" else 0
        sql(f"""
          do $race$ begin
            if (select count(*) from public.transactions where user_id='{owner}' and id='{message}') <> {expected}
               or (select count(*) from public.movo_sync_operations where user_id='{owner}' and operation_id='{message}') <> {expected}
            then raise exception 'race ledger or receipt mismatch'; end if;
            if '{mode}'='erase_after_import' and (exists(select 1 from auth.users where id='{owner}')
                or exists(select 1 from public.movo_friend_transaction_decisions where recipient_id='{owner}'))
            then raise exception 'erasure retained user or decisions'; end if;
          end $race$;
        """, "ordered concurrent consent/erasure outcome: " + mode)


def verify_loan_erasure_races():
    """Require both orders on separate disposable sessions with an observed overlap."""
    from concurrent.futures import ThreadPoolExecutor
    import time
    for index, mode in enumerate(("erasure_first", "loan_first"), 1):
        owner = f"00000000-0000-0000-0000-00000000f{index}01"
        bank = f"10000000-0000-0000-0000-00000000f{index}01"
        request = f"50000000-0000-0000-0000-00000000f{index}01"
        marker = 847000 + index
        sql(f"""
          select set_config('request.jwt.claims','{{"role":"service_role"}}',false);
          insert into auth.users(id,email_confirmed_at) values ('{owner}',now());
          insert into public.movo_manual_plan_grants(user_id,tier,expires_at,reason)
            values ('{owner}','pro',now()+interval '1 day','isolated loan erasure race');
          insert into public.financial_accounts(id,user_id,name,account_type,currency,opening_balance)
            values ('{bank}','{owner}','Synthetic loan bank','bank','PHP',1000);
        """, "seed loan erasure race " + mode)
        actor = f"""set local role authenticated; set local request.jwt.claims='{{"role":"authenticated"}}'; set local request.jwt.claim.sub='{owner}';"""
        service = """set local role service_role; set local request.jwt.claims='{"role":"service_role"}';"""
        posting = f"select (public.create_loan_atomic('{request}','{owner}','Loan race','loan',500,'PHP',true,'{bank}',null,null,0,'[]',null,null)).id;"
        erase = f"insert into public.movo_account_erasure_requests(user_id) values ('{owner}');"
        denied = f"""
          do $block$ begin
            begin
              perform public.create_loan_atomic('{request}','{owner}','Loan race','loan',500,'PHP',true,'{bank}',null,null,0,'[]',null,null);
              raise exception 'erasure-pending loan unexpectedly accepted';
            exception when insufficient_privilege then
              if SQLERRM <> 'authentication_required' then raise; end if;
            end;
          end $block$;
        """
        # Keep the user and receipt present in loan-first until assertions prove
        # that a post-erasure-request replay is also denied; then finish erasure.
        first, second = (service + erase, actor + denied) if mode == "erasure_first" else (actor + posting, service + erase)
        def run(statement):
            return command("psql", *CONN, "-X", "-Atq", "-v", "ON_ERROR_STOP=1", "-d", DATABASE,
                           stdin="begin; set local lock_timeout='10s'; " + statement + " commit;").stdout
        with ThreadPoolExecutor(max_workers=2) as executor:
            first_future = executor.submit(run, first + f" select pg_advisory_xact_lock({marker}); select pg_sleep(2);")
            deadline = time.monotonic() + 10
            while time.monotonic() < deadline:
                held = command("psql", *CONN, "-X", "-Atq", "-d", DATABASE,
                    stdin=f"select exists(select 1 from pg_locks where locktype='advisory' and classid=0 and objid={marker} and granted);").stdout.strip()
                if held == "t":
                    break
                if first_future.done():
                    first_future.result()
                    raise RuntimeError("first loan race ended before overlap")
                time.sleep(0.05)
            else:
                raise RuntimeError("loan erasure race synchronization timed out")
            second_future = executor.submit(run, second)
            first_future.result(timeout=30)
            second_future.result(timeout=30)
        if mode == "loan_first":
            run(actor + denied)
        expected = 1 if mode == "loan_first" else 0
        sql(f"""
          do $race$ begin
            if (select count(*) from public.financial_loans where user_id='{owner}') <> {expected}
              or (select count(*) from public.loan_creation_requests where user_id='{owner}') <> {expected}
              or (select count(*) from public.loan_events where user_id='{owner}') <> {expected}
              or (select count(*) from public.accounting_postings where user_id='{owner}') <> {expected}
              or coalesce((select sum(signed_amount) from public.accounting_postings where user_id='{owner}'),0) <> {expected * 500}
            then raise exception 'loan erasure ordering or accounting mismatch'; end if;
          end $race$;
        """, "ordered loan/erasure result " + mode)
        run(service + f"select public.movo_clear_cloud_records('{owner}'); select public.movo_finish_account_erasure('{owner}');")
        sql(f"""
          do $race$ begin
            if exists(select 1 from auth.users where id='{owner}')
               or exists(select 1 from public.loan_creation_requests where user_id='{owner}')
               or exists(select 1 from public.accounting_postings where user_id='{owner}')
               or exists(select 1 from public.financial_loans where user_id='{owner}')
            then raise exception 'loan erasure retained identity or finance data'; end if;
          end $race$;
        """, "loan erasure clears receipts and financial rows " + mode)


def verify_friend_workspace_concurrency():
    """Keep cancellation/acceptance and report/removal linearizable on real sessions."""
    from concurrent.futures import ThreadPoolExecutor
    from threading import Barrier
    import time
    service = "set local role service_role; set local request.jwt.claims = '{\"role\":\"service_role\"}';"
    def run(statement):
        return command("psql", *CONN, "-X", "-Atq", "-v", "ON_ERROR_STOP=1", "-d", DATABASE,
            stdin="begin; set local lock_timeout='10s'; " + service + statement + " commit;").stdout.strip()
    for index, mode in enumerate(("cancel_first", "accept_first", "duplicate_report", "report_first", "remove_first"), 1):
        a = f"00000000-0000-4000-8000-00000000c{index}01"
        b = f"00000000-0000-4000-8000-00000000c{index}02"
        request = f"10000000-0000-4000-8000-00000000c{index}01"
        connection = f"20000000-0000-4000-8000-00000000c{index}01"
        message = f"30000000-0000-4000-8000-00000000c{index}01"
        sql(f"""
          insert into auth.users(id,email_confirmed_at) values('{a}',now()),('{b}',now());
          insert into public.movo_friend_directory(owner_id,handle,discoverable)
            values('{a}','workspace_race_a_{index}',true),('{b}','workspace_race_b_{index}',true);
        """, "seed workspace ordering " + mode)
        if mode in ("cancel_first", "accept_first"):
            sql(f"insert into public.movo_friend_requests(id,sender,recipient) values('{request}','{a}','{b}');", "seed pending request")
            cancel = f"select public.movo_friend_workspace('{a}','cancel_request','{{\"requestId\":\"{request}\"}}');"
            accept = f"select public.movo_friend_social('{b}','accept_request','{{\"requestId\":\"{request}\"}}');"
            first, second = (cancel, accept) if mode == "cancel_first" else (accept, cancel)
        else:
            sql(f"""
              insert into public.movo_friend_connections(id,member_low,member_high,name_low,name_high) values('{connection}','{a}','{b}','A','B');
              insert into public.movo_friend_messages(id,connection_id,sender_id,client_id,kind,body)
                values('{message}','{connection}','{b}',gen_random_uuid(),'text','Synthetic report ordering');
            """, "seed private message")
            report = f"select public.movo_friend_workspace('{a}','report_message','{{\"connectionId\":\"{connection}\",\"messageId\":\"{message}\"}}');"
            remove = f"select public.movo_friends('{b}','remove',null,null,'{connection}');"
            if mode == "duplicate_report":
                barrier = Barrier(2, timeout=10)
                def report_once():
                    barrier.wait()
                    return run(report)
                with ThreadPoolExecutor(max_workers=2) as executor:
                    results = [future.result(timeout=30) for future in [executor.submit(report_once), executor.submit(report_once)]]
                if not results[0] or results[0] != results[1]:
                    raise RuntimeError("Concurrent message reports returned different receipts")
                sql(f"""do $$ begin
                  if (select count(*) from public.movo_friend_reports where reporter='{a}' and message_id='{message}')<>1
                    or (select hits from public.movo_friend_rate_limits where owner_id='{a}' and action='report_message')<>1
                  then raise exception 'duplicate report or rate penalty'; end if;
                end $$;""", "concurrent report retry: one reference, one rate debit")
                continue
            first, second = (report, remove) if mode == "report_first" else (remove, report)
        marker = 847100 + index
        with ThreadPoolExecutor(max_workers=2) as executor:
            first_future = executor.submit(run, first + f" select pg_advisory_xact_lock({marker}); select pg_sleep(1);")
            deadline = time.monotonic() + 10
            while time.monotonic() < deadline:
                held = command("psql", *CONN, "-X", "-Atq", "-d", DATABASE,
                    stdin=f"select exists(select 1 from pg_locks where locktype='advisory' and classid=0 and objid={marker} and granted);").stdout.strip()
                if held == "t": break
                if first_future.done():
                    first_future.result()
                    raise RuntimeError("Workspace overlap ended early: " + mode)
                time.sleep(0.05)
            else: raise RuntimeError("Workspace ordering timed out: " + mode)
            second_future = executor.submit(run, second)
            first_future.result(timeout=30)
            second_future.result(timeout=30)
        expected = 1 if mode == "accept_first" else 0
        sql(f"""do $$ begin
          if exists(select 1 from public.movo_friend_requests where id='{request}')
            or (select count(*) from public.movo_friend_connections where member_low='{a}' and member_high='{b}')<>{expected}
            or exists(select 1 from public.movo_friend_messages where id='{message}')
            or (select count(*) from public.movo_friend_reports where message_id='{message}' and message_text='Synthetic report ordering')<>{1 if mode == "report_first" else 0}
          then raise exception 'workspace ordering violated'; end if;
        end $$;""", "ordered workspace result: " + mode)


def verify_ai_reporting_candidate():
    """Exercise the canonical migration already applied by the isolated upgrade."""
    from concurrent.futures import ThreadPoolExecutor
    from threading import Barrier
    import json
    sql((ROOT / "supabase/tests/ai_reporting_candidate.test.sql").read_text(), "AI report owner authorization and deletion/rate durability")
    owner = "a3480000-0000-4000-8000-000000000010"
    thread = "b3480000-0000-4000-8000-000000000010"
    message = "c3480000-0000-4000-8000-000000000010"
    sql(f"""
      select set_config('request.jwt.claims','{{"role":"service_role"}}',false);
      insert into auth.users(id,email_confirmed_at) values('{owner}',now());
      insert into public.movo_ai_conversations(id,user_id,title) values('{thread}','{owner}','Fictional concurrent report');
      set role service_role;
      insert into public.movo_ai_messages(id,conversation_id,user_id,role,content,server_generated) values('{message}','{thread}','{owner}','assistant','Fictional',true);
      reset role;
    """, "seed synthetic report race")
    barrier = Barrier(2, timeout=10)
    def submit():
        barrier.wait()
        return json.loads(command("psql", *CONN, "-X", "-Atq", "-v", "ON_ERROR_STOP=1", "-d", DATABASE, stdin=f"""
          begin; set local role service_role; set local request.jwt.claims = '{{"role":"service_role"}}'; set local lock_timeout='10s';
          select public.movo_report_ai_message('{owner}','{message}','privacy');
          commit;
        """).stdout.strip())
    with ThreadPoolExecutor(max_workers=2) as executor:
        futures = [executor.submit(submit) for _ in range(2)]
        results = [f.result(timeout=30) for f in futures]
    if results[0] != results[1] or results[0].get("ok") is not True:
        raise RuntimeError("Concurrent AI report receipts differ")
    sql(f"""do $$ begin
      if (select count(*) from public.movo_ai_reports where user_id='{owner}')<>1
        or (select hits from public.movo_ai_report_rate where user_id='{owner}') is distinct from 1
      then raise exception 'duplicate AI report debit'; end if;
    end $$;""", "concurrent report one receipt and one debit")

    # Two moderators race the same pending case. Only the winning decision
    # may be audited, and neither actor may retrieve the response afterwards.
    reviewers = ("a3480000-0000-4000-8000-000000000011", "a3480000-0000-4000-8000-000000000012")
    receipt = results[0]["reportId"]
    sql(f"""insert into auth.users(id,email_confirmed_at) values
      ('{reviewers[0]}',now()),('{reviewers[1]}',now());""", "seed synthetic AI moderators")
    decisions = Barrier(2, timeout=10)

    def decide(actor, action):
        decisions.wait()
        return json.loads(command("psql", *CONN, "-X", "-Atq", "-v", "ON_ERROR_STOP=1", "-d", DATABASE, stdin=f"""
          begin; set local role service_role; set local request.jwt.claims = '{{"role":"service_role"}}'; set local lock_timeout='10s';
          select public.movo_ai_moderation_action('{actor}','{action}','{receipt}','pending');
          commit;
        """).stdout.strip())

    with ThreadPoolExecutor(max_workers=2) as executor:
        futures = [executor.submit(decide, actor, action)
                   for actor, action in zip(reviewers, ("reviewed", "dismissed"))]
        outcomes = [future.result(timeout=30) for future in futures]
    if outcomes.count({"ok": True}) != 1 or outcomes.count({"error": "report_changed"}) != 1:
        raise RuntimeError("Concurrent moderation decisions did not resolve exactly once")
    sql(f"""begin; set local role service_role; set local request.jwt.claims = '{{"role":"service_role"}}';
      do $$ begin
        if (select count(*) from public.movo_ai_moderation_access where report_id='{receipt}')<>1
          or public.movo_ai_moderation_action('{reviewers[0]}','inspect','{receipt}',null)->>'error' is distinct from 'report_unavailable'
          or public.movo_ai_moderation_action('{reviewers[1]}','inspect','{receipt}',null)->>'error' is distinct from 'report_unavailable'
        then raise exception 'closed case inspection or duplicate decision'; end if;
      end $$; commit;
      delete from auth.users where id in ('{reviewers[0]}','{reviewers[1]}');""", "one decision and no closed case inspection")

    # The real account erasure request acquires the same owner lock.
    # A freeze-first interleaving must reject a new report without a second debit.
    from time import monotonic, sleep
    marker = 937300
    def freeze():
        return command("psql", *CONN, "-X", "-Atq", "-v", "ON_ERROR_STOP=1", "-d", DATABASE, stdin=f"""
          begin; set local role service_role; set local request.jwt.claims = '{{"role":"service_role"}}';
          insert into public.movo_account_erasure_requests(user_id) values('{owner}');
          select pg_advisory_xact_lock({marker}); select pg_sleep(1); commit;
        """)
    def retry():
        return json.loads(command("psql", *CONN, "-X", "-Atq", "-v", "ON_ERROR_STOP=1", "-d", DATABASE, stdin=f"""
          begin; set local role service_role; set local request.jwt.claims = '{{"role":"service_role"}}'; set local lock_timeout='10s';
          select public.movo_report_ai_message('{owner}','{message}','privacy'); commit;
        """).stdout.strip())
    with ThreadPoolExecutor(max_workers=2) as executor:
        first=executor.submit(freeze)
        deadline=monotonic()+10
        while monotonic()<deadline:
            held=command("psql", *CONN, "-X", "-Atq", "-d", DATABASE, stdin=f"select exists(select 1 from pg_locks where locktype='advisory' and classid=0 and objid={marker} and granted);").stdout.strip()
            if held=="t": break
            if first.done(): first.result(); raise RuntimeError("freeze overlap ended early")
            sleep(.05)
        else: raise RuntimeError("freeze overlap timed out")
        second=executor.submit(retry)
        first.result(timeout=30)
        if second.result(timeout=30).get("error")!="message_unavailable":
            raise RuntimeError("Report accepted after freeze")
    sql(f"""begin; set local request.jwt.claims = '{{"role":"service_role"}}'; set local role service_role;
      select public.movo_finish_account_erasure('{owner}'); commit;""", "erase synthetic concurrent reporter via canonical RPC")
    sql(f"""do $$ begin
      if exists(select 1 from public.movo_ai_reports where user_id='{owner}')
        or exists(select 1 from public.movo_ai_report_rate where user_id='{owner}')
      then raise exception 'AI report owner erase'; end if;
    end $$;""", "verify AI report erasure cascade")


def verify_ai_meter_race():
    from concurrent.futures import ThreadPoolExecutor
    actor = uuid.uuid4()
    sql(f"""
        set request.jwt.claims='{{"role":"service_role"}}';
        insert into auth.users(id,email_confirmed_at) values ('{actor}',now());
    """, "seed isolated AI quota actor")

    def reserve(_):
        return command("psql", *CONN, "-qAtX", "-v", "ON_ERROR_STOP=1", "-d", DATABASE, stdin=f"""
            set request.jwt.claims='{{"role":"service_role"}}';
            set role service_role;
            select coalesce(public.movo_reserve_ai_request('{actor}','chat',false)::text,'denied');
        """).stdout.strip()

    with ThreadPoolExecutor(max_workers=12) as pool:
        results = list(pool.map(reserve, range(40)))
    ids = [uuid.UUID(item) for item in results if item != "denied"]
    if len(ids) != 7 or len(set(ids)) != 7:
        raise RuntimeError("AI metering race exceeded or underfilled daily allowance")
    sql(f"""
        do $$ begin
          if (select sum(held) from public.movo_ai_meter where actor='{actor}')<>315000 then
            raise exception 'invalid_concurrent_charges'; end if;
        end $$;
        update public.movo_ai_meter set billed=10000000,
            booked_at=date_trunc('month',now() at time zone 'UTC') at time zone 'UTC'
          where id='{ids[0]}';
        set request.jwt.claims='{{"role":"service_role"}}';
        set role service_role;
        do $$ begin
          if public.movo_reserve_ai_request('{actor}','chat',true) is not null then
            raise exception 'month_overrun'; end if;
        end $$;
        reset role;
        delete from public.movo_ai_meter where actor='{actor}';
        delete from auth.users where id='{actor}';
    """, "40 concurrent requests, seven holds and monthly cap")


def main():
    command("createdb", *CONN, DATABASE)
    try:
        sql(BOOTSTRAP, "local Supabase fixture")
        migrations = sorted((ROOT / "supabase" / "migrations").glob("*.sql"))
        # Preserve the historical no-session client rehearsals on their original
        # schema, then exercise the provider-session cutover with real RLS below.
        sessions = ROOT / "supabase/migrations/20261220220000_live_sessions_and_sync.sql"
        migrations.remove(sessions)
        preference_revision = ROOT / "supabase/migrations/20261221041000_owner_preference_revision.sql"
        migrations.remove(preference_revision)
        if len(migrations) < 28:
            raise RuntimeError("Expected complete MOVO migration history (at least 28)")
        # Main already contains migrations newer than the staged PR. Rehearse
        # the upgrade from that deployed schema with only the three PR stages pending.
        upgrade_versions = ("20261111133000", "20261111133100", "20261111133200")
        # Rehearse the pending chat/import/loan/workspace capabilities and forward grant fixes.
        # This is a repository-derived approximation, not a production dump.
        pending_versions = ("20261123131500", "20261123170000", "20261124030000", "20261127114611", "20261127212047", "20261127234509", "20261201003000", "20261201124128", "20261201130000", "20261201130001", "20261203000000", "20261204090000", "20261217010000", "20261217164638", "20261218011712", "20261219220000", "20261226020000", "20261226060000")
        pending = [migration for migration in migrations if migration.name[:14] in pending_versions]
        if tuple(migration.name[:14] for migration in pending) != pending_versions:
            raise RuntimeError("Unexpected pending friend/loan/workspace/withdrawal migration sequence")
        baseline = [migration for migration in migrations if migration.name[:14] not in upgrade_versions + pending_versions]
        upgrade = [migration for migration in migrations if migration.name[:14] in upgrade_versions]
        if tuple(migration.name[:14] for migration in upgrade) != upgrade_versions:
            raise RuntimeError("Unexpected PR274 migration sequence or missing upgrade step")
        # These historical contracts assert the exact policies and indexes at
        # their own revision. Later migrations intentionally change those sets.
        checkpoints = {
            "20261029032314": "nasrinai_chat_isolation.test.sql",
            "20261030160000": "user_preferences_isolation.test.sql",
            "20261103020000": "security_hardening.test.sql",
            "20261104145120": "account_qr_storage.test.sql",
            "20261105110000": "payment_policy_and_indexes.test.sql",
            "20261105152530": "store_entitlements.test.sql",
        }
        for migration in baseline:
            sql(migration.read_text(), "baseline: " + migration.name)
            test = checkpoints.pop(migration.name[:14], None)
            if test:
                sql((ROOT / "supabase/tests" / test).read_text(), test)
        if checkpoints:
            raise RuntimeError(f"Missing historical migration checkpoints: {checkpoints}")
        # Preserve the clean baseline before seeding the TWO fake owners.
        # Their rows must never influence independent owner/retention tests.
        clean_baseline_snapshot = snapshot_bytes()
        sql((ROOT / "supabase/tests/pr274_legacy_preupgrade_fixture.sql").read_text(),
            "old client raw write contract before PR274, with synthetic data")
        pre_upgrade_snapshot = snapshot_bytes()
        for migration in upgrade:
            sql(migration.read_text(), "staged: " + migration.name)
        sql((ROOT / "supabase/tests/pr274_postupgrade_rehearsal.sql").read_text(),
            "PR274 migration account clear, retention and old-client compatibility")
        # This proves only a disposable snapshot restore. Production needs PITR,
        # separate provider snapshots and a confirmed rollback window.
        verify_disposable_rollback(pre_upgrade_snapshot)
        # All synthetic pre-upgrade fixtures persisted outside their raw-write
        # subtransaction. Restore a clean pre-fixture baseline and apply the
        # exact same three migrations again for isolated regression suites.
        # This is safe ONLY because DATABASE is a randomly created CI-only DB.
        if not DATABASE.startswith("movo_security_test_") or not os.environ.get("MOVO_TEST_PG_CONTAINER", "").strip():
            raise RuntimeError("Cannot reset a non-disposable database")
        command("dropdb", *CONN, "--force", DATABASE)
        command("createdb", *CONN, DATABASE)
        restore_into_generated_test_database(clean_baseline_snapshot, DATABASE)
        for migration in upgrade:
            sql(migration.read_text(), "clean schema: " + migration.name)
        sql("""
          do $$ begin
            if to_regclass('public.movo_friend_messages') is not null
              or to_regclass('public.movo_friend_transaction_decisions') is not null
              or to_regclass('public.loan_creation_requests') is not null
              or to_regclass('public.movo_referral_withdrawals') is not null
            then raise exception 'pending migrations already present in rehearsal baseline'; end if;
          end $$;
        """, "pending capabilities absent before isolated upgrade")
        for migration in pending:
            if migration.name[:14] == "20261127212047":
                sql(r"""
                  begin;
                  set local role service_role;
                  do $$ begin
                    begin
                      perform public.movo_friend_workspace(
                        '00000000-0000-4000-8000-00000000a199','outgoing_requests','{}');
                      raise exception 'Hosted Auth permission gap was not reproduced';
                    exception when insufficient_privilege then
                      if SQLERRM not like '%users%' then raise; end if;
                    end;
                  end $$;
                  rollback;
                """, "hosted column-only Auth grants reproduce workspace permission failure before fix")
            if migration.name[:14] == "20261127234509":
                sql(r"""
                  begin;
                  set local role service_role;
                  do $$ begin
                    if not has_table_privilege(current_user,'public.transactions','INSERT')
                       or not has_table_privilege(current_user,'public.transactions','UPDATE')
                       or not has_table_privilege(current_user,'public.transactions','DELETE') then
                      raise exception 'Hosted raw server ledger grant gap was not reproduced';
                    end if;
                  end $$;
                  update public.transactions set merchant=merchant where false;
                  rollback;
                """, "hosted defaults reproduce raw server ledger access before the fence")
            sql(migration.read_text(), "pending capability upgrade: " + migration.name)
        verify_equivalence(ROOT, baseline + upgrade + pending, BOOTSTRAP, sql, command, CONN, DATABASE, RESTORE_DATABASE)
        sql((ROOT / "supabase/tests/client_database_permission_hardening.test.sql").read_text(),
            "five-table effective client ACL, own CRUD, cross-tenant and TRUNCATE denial")
        sql((ROOT / "supabase/tests/database_final_hardening.test.sql").read_text(),
            "17 privileged RPC inventory, constrained grants, owner controls and erasure checks")
        sql((ROOT / "supabase/tests/referral_erasure_guard.test.sql").read_text(),
            "redemption blocked during pending account erasure")
        sql((ROOT / "supabase/tests/service_ledger_write_fence.test.sql").read_text(),
            "hosted service grants deny raw ledger writes and preserve idempotent automation")
        sql((ROOT / "supabase/tests/automation_dedup.test.sql").read_text(),
            "device-token idempotency, cross-source duplicates and distinct ledger entries")
        sql((ROOT / "supabase/tests/automation_transfers.test.sql").read_text(),
            "transfer retries, revoked credentials, account ownership and currency isolation")
        sql((ROOT / "supabase/tests/automation_inbox.test.sql").read_text(),
            "device opt-in, retry-safe automation inbox and cross-user resolution denial")
        sql((ROOT / "supabase/tests/security_definer_tenant_isolation.test.sql").read_text(),
            "12 SECURITY DEFINER cross-tenant denials and owner-only controls")
        sql((ROOT / "supabase/tests/hybrid_sync_operations.test.sql").read_text(),
            "Hybrid sync idempotency, CAS, precision, tenant isolation and entitlement")
        sql((ROOT / "supabase/tests/transaction_mutation_integrity.test.sql").read_text(),
            "Transaction grants, linked posting status, reversal reset and tenant isolation")
        sql((ROOT / "supabase/tests/scheduled_log_occurrence_guard.test.sql").read_text(),
            "scheduled log: one per occurrence across accounts, active schedules and current occurrence only")
        sql((ROOT / "supabase/tests/atomic_scheduled_log_operation.test.sql").read_text(),
            "scheduled log: atomic ledger, advancement, acknowledgement and legacy compatibility")
        verify_scheduled_log_concurrency()
        sql((ROOT / "supabase/tests/scheduling_client_grants.test.sql").read_text(),
            "scheduling and reminder client grants, owner CRUD and tenant isolation")
        sql((ROOT / "supabase/tests/posted_allocation_balances.test.sql").read_text(),
            "Pending income/expense/transfer exclusion and posted allocation reconciliation")
        sql((ROOT / "supabase/tests/release_fk_covering_indexes.test.sql").read_text(),
            "five audited foreign-key covering index assertions")
        sql((ROOT / "supabase/tests/owner_account_deletion_fks.test.sql").read_text(),
            "owner audit immutability and account deletion without FK obstruction")
        sql((ROOT / "supabase/tests/owner_app_studio.test.sql").read_text(),
            "owner settings: public read of public keys only, audited conflict-checked saves, private store figures")
        sql((ROOT / "supabase/tests/ai_financial_consent.test.sql").read_text(),
            "NasrinAI consent: owner grant and revoke, cross-tenant and anonymous denial")
        sql((ROOT / "supabase/tests/account_erasure_retention.test.sql").read_text(),
            "Direct transaction denial, owner-only account erasure and bounded retention")
        sql((ROOT / "supabase/tests/bills_payments.test.sql").read_text(),
            "bill payments, ledger amounts and cross-tenant denial")
        sql((ROOT / "supabase/tests/obligation_account_postings.test.sql").read_text(),
            "obligation cash-posting and authorization contracts")
        sql((ROOT / "supabase/tests/private_friends.test.sql").read_text(),
            "private invite lifecycle, two-party visibility and account deletion")
        sql((ROOT / "supabase/tests/friend_social.test.sql").read_text(),
            "discoverable usernames, recipient approval, snapshot revocation and avatar isolation")
        sql((ROOT / "supabase/tests/friend_chat.test.sql").read_text(),
            "private friend chats: cross-user denial, projected cards, idempotency and block deletion")
        sql((ROOT / "supabase/tests/friend_transaction_import.test.sql").read_text(),
            "recipient consent, immutable import receipt, account mapping and cascade")
        sql((ROOT / "supabase/tests/friend_workspace.test.sql").read_text(),
            "owner-scoped outgoing requests, message report references and erasure")
        sql((ROOT / "supabase/tests/friend_report_review.test.sql").read_text(),
            "friend report desk: no own cases, one message at a time, recorded decisions, copies that survive blocking and account deletion")
        sql((ROOT / "supabase/tests/friend_report_copy.test.sql").read_text(),
            "reported texts outlive block and removal by either side, until the case is closed or an account is deleted")
        sql((ROOT / "supabase/tests/loan_payment_accounts.test.sql").read_text(),
            "loan payment account isolation, currency and single-ledger posting")
        sql((ROOT / "supabase/tests/atomic_loan_disbursement.test.sql").read_text(),
            "atomic loan disbursement, payload replay, rollback and account isolation")
        verify_atomic_loan_concurrency()
        verify_loan_erasure_races()
        verify_friend_workspace_concurrency()
        verify_friend_import_concurrency()
        verify_friend_import_revocation_races()
        sql((ROOT / "supabase/tests/openrouter_meter.test.sql").read_text(),
            "service-only AI meter, quota, replay and user erasure")
        verify_ai_meter_race()
        verify_ai_reporting_candidate()
        sql((ROOT / "supabase/tests/live_sessions_fixture.sql").read_text(), "synthetic Supabase sessions")
        sql(sessions.read_text(), "live sessions and workspace change feed")
        sql((ROOT / "supabase/tests/live_sessions_and_sync.test.sql").read_text(),
            "owner visibility, targeted sign-out, expired and revoked access, tombstones and change feed")
        sql(preference_revision.read_text(), "server preference revision")
        sql((ROOT / "supabase/tests/cross_device_restore.test.sql").read_text(),
            "cross-device restoration, revision conflict and financial isolation")
        print("PASS isolated finance authorization: no customer database accessed")
    finally:
        if not DATABASE.startswith("movo_security_test_") or not RESTORE_DATABASE.startswith("movo_rollback_test_"):
            raise RuntimeError("Safety guard: unexpected test database name")
        command("dropdb", *CONN, "--if-exists", "--force", RESTORE_DATABASE)
        command("dropdb", *CONN, "--if-exists", "--force", DATABASE)


if __name__ == "__main__":
    main()
