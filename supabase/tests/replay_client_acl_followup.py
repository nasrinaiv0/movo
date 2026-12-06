"""Review-only ACL replay, using the successful existing chronological report.

Lives under supabase/tests so a database-only PR need not trigger native signing.
The existing chronological and full financial regression jobs remain unchanged.
"""
import json
import os
import runpy
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


def verified_orders(report, migrations):
    """Require complete, successful prior replay evidence and exact file inventory."""
    if report.get("errors") != [] or report.get("full_schema_delta") != {
        "staged_only": [], "chronological_only": []
    }:
        raise RuntimeError("Existing full catalog gate must pass before follow-up")
    names = sorted(p.name for p in migrations)
    prior = [n for n in names if n.startswith("20261203000000_")]
    if len(prior) != 1 or len(set(names)) != len(names):
        raise RuntimeError("Prior ACL migration inventory changed")
    pivot = names.index(prior[0])
    if report.get("migration_count") != pivot:
        raise RuntimeError("Historical migration count changed")
    orders = {}
    for label in ("staged", "chronological"):
        order = report[label + "_order"]
        previous = report[label]
        if (previous.get("acl_regression") != "passed"
                or previous.get("unresolved_public_live_delta") != []
                or previous.get("post_candidate") != names[pivot + 1:]
                or len(order) != pivot or set(order) != set(names[:pivot])):
            raise RuntimeError("Unverified or incomplete prior replay: " + label)
        orders[label] = order + [prior[0]] + names[pivot + 1:]
    if orders["chronological"] != names:
        raise RuntimeError("Chronological replay order drift")
    return orders


def main():
    if (os.environ.get("GITHUB_ACTIONS") != "true"
            or not os.environ.get("MOVO_TEST_PG_CONTAINER", "").strip()
            or os.environ.get("MOVO_TEST_PGHOST") != "127.0.0.1"):
        raise RuntimeError("Requires the existing disposable CI PostgreSQL service")
    sys.path.insert(0, str(ROOT / "scripts"))
    h = runpy.run_path(str(ROOT / "scripts/test-finance-rpc-isolation-local.py"))
    from client_acl_followup import TARGETS, verify_followup
    command, sql, conn = h["command"], h["sql"], h["CONN"]
    runner = Path(os.environ["RUNNER_TEMP"]).resolve()
    report = json.loads((runner / "movo-client-acl-catalog.json").read_text())
    migrations = ROOT / "supabase/migrations"
    orders = verified_orders(report, list(migrations.glob("*.sql")))
    result = {}
    for label, database in (("staged", h["DATABASE"]), ("chronological", h["RESTORE_DATABASE"])):
        command("createdb", *conn, database)
        try:
            sql(h["BOOTSTRAP"], label + " isolated bootstrap", database)
            for name in orders[label]:
                sql((migrations / name).read_text(), label + ": " + name, database)
            sql("do $$ begin if exists(select 1 from auth.users) then raise exception 'Nonempty replay'; end if; end $$;",
                label + " synthetic-only schema", database)
            result[label] = verify_followup(ROOT, database, sql, command, conn)
            expected = {"relation:public." + name for name in TARGETS}
            if set(result[label]["changed_relations"]) != expected:
                raise RuntimeError("Replay did not reproduce all 15 audited target ACL deltas: " + label)
        finally:
            command("dropdb", *conn, "--if-exists", "--force", database)
    if result["staged"]["sha256"] != result["chronological"]["sha256"]:
        raise RuntimeError("Replayed candidate hashes differ")
    (runner / "movo-client-acl-followup/evidence/replay-results.json").write_text(
        json.dumps(result, indent=2) + "\n")
    print("PASS follow-up ACL in both previously verified replay orders", flush=True)


if __name__ == "__main__":
    main()
