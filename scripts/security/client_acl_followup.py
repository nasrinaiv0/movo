"""Only called by the existing disposable PostgreSQL CI harness."""
import hashlib
import json
import os
import re
from pathlib import Path

TARGETS = {
    "payment_reminder_events", "payment_reminder_preferences", "scheduled_transactions",
    "accounting_postings", "bill_occurrences", "bill_payments", "budgets",
    "financial_accounts", "goal_allocations", "loan_events", "movo_ai_conversations",
    "movo_ai_messages", "profiles", "receivable_events", "transactions",
}


def verify_followup(root, database, sql, command, conn):
    if (os.environ.get("GITHUB_ACTIONS") != "true"
            or not os.environ.get("MOVO_TEST_PG_CONTAINER", "").strip()
            or conn[:2] != ["-h", "127.0.0.1"]
            or not database.startswith(("movo_security_test_", "movo_rollback_test_"))):
        raise RuntimeError("ACL candidate requires generated disposable CI database")
    candidate_dir = (Path(os.environ["RUNNER_TEMP"]) / "movo-client-acl-followup/evidence").resolve()
    candidate = Path(os.environ["MOVO_CLIENT_ACL_FOLLOWUP_CANDIDATE"]).resolve()
    if (candidate.parent != candidate_dir
            or not re.fullmatch(r"\d{14}_movo_client_acl_followup\.sql", candidate.name)
            or candidate.name[:14] <= "20261204090000"):
        raise RuntimeError("Unexpected generated ACL migration path or version")
    source = (root / "docs/engineering/candidates/MOVO_CLIENT_ACL_FOLLOWUP.sql").read_bytes()
    if candidate.read_bytes() != source:
        raise RuntimeError("Generated ACL migration does not match reviewed source")
    catalog_sql = (root / "supabase/tests/client_acl_catalog.sql").read_text()

    def catalog():
        return json.loads(command("psql", *conn, "-X", "-v", "ON_ERROR_STOP=1",
                                  "-Atq", "-d", database, stdin=catalog_sql).stdout)["objects"]

    before = catalog()
    sql(source.decode("utf-8"), "forward-only ACL candidate", database)
    after = catalog()
    changed = {key for key in before.keys() & after.keys() if before[key] != after[key]}
    allowed = {"relation:public." + table for table in TARGETS}
    if before.keys() != after.keys() or not changed <= allowed:
        raise RuntimeError("Unexpected full catalog delta: " + repr(sorted(changed - allowed)))
    sql(source.decode("utf-8"), "ACL candidate idempotency", database)
    if catalog() != after:
        raise RuntimeError("ACL candidate is not idempotent")
    sql((root / "supabase/tests/client_acl_followup.test.sql").read_text(),
        "owner CRUD, tenant isolation, anonymous denial, schedule ownership and no ledger side effects", database)
    if catalog() != after:
        raise RuntimeError("Synthetic regression changed schema")
    return {"generated_filename": candidate.name, "sha256": hashlib.sha256(source).hexdigest(),
            "changed_relations": sorted(changed), "catalog_delta": "ACL targets only",
            "idempotency": "passed", "synthetic_regression": "passed"}
