"""Read-only production catalog fingerprints vs two disposable repository replays.
No production endpoint, secrets or data access. Full dump delta is never filtered.
"""
import hashlib
import json
import os
import runpy
from collections import Counter
from pathlib import Path
from security.historical_migration_equivalence import tokens

ROOT = Path(__file__).resolve().parents[1]
REPORT = Path(os.environ["RUNNER_TEMP"]) / "movo-client-acl-catalog.json"
h = runpy.run_path(str(ROOT / "scripts/test-finance-rpc-isolation-local.py"))
sql, command, conn = h["sql"], h["command"], h["CONN"]
db, alt = h["DATABASE"], h["RESTORE_DATABASE"]
bootstrap = h["BOOTSTRAP"]
catalog_sql = (ROOT / "supabase/tests/client_acl_catalog.sql").read_text()
live = json.loads((ROOT / "supabase/tests/client_acl_live_catalog.json").read_text())
adjudication = json.loads((ROOT / "supabase/tests/client_acl_live_adjudication.json").read_text())
candidate = "20261203000000"
paths = sorted((ROOT / "supabase/migrations").glob("*.sql"))
names = [p.name[:14] for p in paths]
assert names.count(candidate) == 1 and names.index(candidate) == 58
old = paths[:58]
# Migrations added after the ACL candidate are replayed after its catalog checks, so the candidate delta stays exact.
later = paths[59:]
upgrade = ("20261111133000", "20261111133100", "20261111133200")
pending = ("20261123131500", "20261123170000", "20261124030000", "20261127114611", "20261127212047", "20261127234509", "20261201003000", "20261201124128", "20261201130000", "20261201130001")
staged = [p for p in old if p.name[:14] not in upgrade + pending] + [p for p in old if p.name[:14] in upgrade] + [p for p in old if p.name[:14] in pending]
assert len(staged) == len(old) and set(staged) == set(old)
report = {"reference":live["source"],"live_scope":live["scope"],"migration_count":len(old),"chronological_order":[p.name for p in old],"staged_order":[p.name for p in staged],"errors":[]}
def catalog(name):
    raw=command("psql",*conn,"-X","-v","ON_ERROR_STOP=1","-Atq","-d",name,stdin=catalog_sql).stdout
    return json.loads(raw)
def snapshot(name):
    raw=command("pg_dump",*conn,"--schema-only","--quote-all-identifiers","-d",name).stdout
    return tokens(raw)
REPLAY_ONLY_SQL = r"""
SELECT coalesce(jsonb_agg(k ORDER BY k), '[]'::jsonb) FROM (
 SELECT 'routine:'||n.nspname||'.'||p.proname||'('||pg_get_function_identity_arguments(p.oid)||')' AS k
 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
 JOIN pg_depend d ON d.classid='pg_proc'::regclass AND d.objid=p.oid AND d.deptype='e'
 JOIN pg_extension e ON e.oid=d.refobjid AND e.extname='pgcrypto'
 WHERE n.nspname='public'
 UNION ALL
 SELECT 'constraint:'||n.nspname||'.'||c.relname||'.'||k.conname
 FROM pg_constraint k JOIN pg_class c ON c.oid=k.conrelid JOIN pg_namespace n ON n.oid=c.relnamespace
 WHERE n.nspname='public' AND k.contype::text='n' AND current_setting('server_version_num')::int>=180000
) keys;
"""
def replay_only(name):
    raw=command("psql",*conn,"-X","-v","ON_ERROR_STOP=1","-Atq","-d",name,stdin=REPLAY_ONLY_SQL).stdout
    return set(json.loads(raw))
def unresolved(d,allowed_right):
    """Public live differences not covered by an exact adjudicated key on the expected side or a replay-derived rule."""
    left=[]
    for side,keys in d.items():
        for k in keys:
            if not k.split(":",1)[1].startswith("public."): continue
            entry=adjudication["keys"].get(k)
            if entry and entry["side"]==side: continue
            if side=="only_right" and k in allowed_right: continue
            left.append(side+" "+k)
    return left
def delta(a,b):
    return {"only_left":sorted(a.keys()-b.keys()),"only_right":sorted(b.keys()-a.keys()),"changed":sorted(k for k in a.keys()&b.keys() if a[k]!=b[k])}
def digest(values):
    return hashlib.sha256(json.dumps(values,ensure_ascii=False,separators=(",",":")).encode()).hexdigest()
def replay(name,order,label):
    command("createdb",*conn,name)
    sql(bootstrap,label+" bootstrap",name)
    for p in order: sql(p.read_text(),label+": "+p.name,name)
    sql("do $$ begin if exists(select 1 from auth.users) then raise exception 'nonempty replay'; end if; end $$;","no user data",name)
try:
    states={}
    for name,order,label in ((db,staged,"staged"),(alt,old,"chronological")):
        try:
            replay(name,order,label)
            before=catalog(name)
            dump=snapshot(name)
            states[label]=(before,dump)
            report[label]={"server_major":before["server_major"],"catalog_objects":len(before["objects"]),"schema_digest":digest(dump),"live_catalog_delta":delta(live["objects"],before["objects"])}
            allowed=replay_only(name)
            if before["server_major"]<=live["server_major"]:
                allowed={k for k in allowed if not k.startswith("constraint:")}
            report[label]["unresolved_public_live_delta"]=unresolved(report[label]["live_catalog_delta"],allowed)
            sql(paths[58].read_text(),label+" forward ACL",name)
            after=catalog(name)
            change=delta(before["objects"],after["objects"])
            report[label]["candidate_delta"]=change
            expected={"relation:public."+t for t in ("payment_attempts","financial_bills","financial_loans","financial_receivables","savings_goals")}
            if change["only_left"] or change["only_right"] or set(change["changed"])!=expected:
                raise RuntimeError("Unexpected candidate catalog delta")
            sql((ROOT/"supabase/tests/client_database_permission_hardening.test.sql").read_text(),label+" fictional ACL regression",name)
            report[label]["acl_regression"]="passed"
            for p in later:
                if p.name == "20261220220000_live_sessions_and_sync.sql":
                    sql((ROOT/"supabase/tests/live_sessions_fixture.sql").read_text(),label+" provider fixture",name)
                sql(p.read_text(),label+" post-candidate: "+p.name,name)
            report[label]["post_candidate"]=[p.name for p in later]
        except Exception as exc:
            report["errors"].append(label+": "+str(exc))
    if len(states)==2:
        left,right=states["staged"][1],states["chronological"][1]
        report["full_schema_delta"]={"staged_only":list((Counter(left)-Counter(right)).elements()),"chronological_only":list((Counter(right)-Counter(left)).elements())}
        if left!=right: report["errors"].append("Chronological and staged full schema differ; independent adjudication required")
    else: report["errors"].append("Both complete schema replays required")
    # Hosted Auth/Storage stubs and PostgreSQL version can differ. The full live
    # fingerprint delta stays in the artifact unfiltered. A public-schema difference
    # passes only when it is adjudicated in client_acl_live_adjudication.json (exact
    # key and side, with a reason) or is replay-only pgcrypto/PostgreSQL 18 metadata.
    for label in states:
        left=report[label]["unresolved_public_live_delta"]
        if left:
            print(label+" unresolved public live differences:\n  "+"\n  ".join(left[:200]))
            report["errors"].append(label+": "+str(len(left))+" unresolved public live catalog differences (listed above and in the artifact)")
finally:
    for name in (alt,db):
        command("dropdb",*conn,"--if-exists","--force",name)
    REPORT.write_text(json.dumps(report,indent=2)+"\n")
    print(json.dumps({k:v for k,v in report.items() if k not in ("chronological_order","staged_order","full_schema_delta")},indent=2)[:9000])
if report["errors"]:
    raise SystemExit("Catalog acceptance HOLD: "+"; ".join(report["errors"]))
print("PASS chronological/staged replay and public catalog gate; historical data provenance still unproven")
