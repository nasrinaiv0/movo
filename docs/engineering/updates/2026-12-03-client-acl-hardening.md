# Client database ACL hardening — 2026-12-03

Draft stacked candidate from frozen PR #366 head 00041acec13b5616ccf7da5eff3275fd16a24247, targeting main for existing pull_request CI. Do not merge before #366 acceptance and separate review. No change to #366, production, payout configuration, historical records or existing release gates.

## Scope
Read-only audit identified 5 tables with authenticated TRUNCATE, REFERENCES, TRIGGER and MAINTAIN privileges and payment_attempts with all anon table grants. RLS is not protection against TRUNCATE. No demonstrated reachable HTTP exploit. New forward migration revokes only confirmed excess grants, retains owner CRUD, checks RLS, effective role grants and unchanged service privileges transactionally. Existing tests remain; additional two fictional owners exercise all five tables with real role switches, CRUD, cross-tenant and truncate denials. All fixture writes roll back. No service grant changes, policy rewrites, historical replay or data backfill on production.

## Chronological evidence
Read-only catalog snapshot: 1546 fingerprints (68 relations, 591 columns, 413 constraints, 238 indexes, 86 routines, 88 policies, 61 triggers, 1 sequence) captured on PG17. Only object names and hashes are stored; no row data or credentials. Public schema plus auth.users and storage.objects/buckets metadata. Fresh replay of all 58 frozen migration files in true filename order versus existing staged sequence in disposable PostgreSQL 17.11 and 18. Full schema-only pg_dump comparison (existing conservative lexer, no statement filtering beyond its established normalization); record every fingerprint delta versus hosted catalog, including managed stub differences, and fail on unresolved public differences. No proof of historic data transformations or chronological production history; 6 unresolved records remain untouched. The new migration's before/after catalog delta must be exactly five relation ACL fingerprints, and the full suite must pass. No historical metadata repair. CI artifacts retain all differences. Hosted managed schema, extensions, role defaults and server-major deparsing may differ; no generic allowlist or silent filtering. Review actual differences before any follow-up. A complete hosted schema restore is not asserted.

## Independent Claude review
Review exact commit and archived artifacts; verify no unrelated changes or privilege widening, role inheritance, RLS, CRUD, service contract, transaction atomicity, MAINTAIN compatibility, chronological ordering and all catalog differences. Check 18 existing release gates, iOS, rollback risk, Auth leaked-password warning, and six historical provenance gaps. No approval until exact-head evidence. No paid resources, production writes, merge or publication. No independent reviewer connected. Use only existing disposable CI service. Supabase CLI not available in local sandbox; filename assigned explicitly for this review candidate, not generated via CLI; validate version uniqueness before deployment. Do not apply to production.

## CI fix: signed-in fixture for the cross-tenant row (2026-12-02)
- **Failure.** Both isolated financial RPC regressions (PostgreSQL 17.11 and 18) failed at the first fixture in `client_database_permission_hardening.test.sql`. The fixture inserts user B's "foreign" `payment_attempts` row before any JWT claims are set. The existing `enforce_movo_cloud_plan` trigger therefore saw no signed-in owner and raised `sign_in_required`.
- **Fix.** The fixture now sets B's `authenticated` claims before creating B's row, in every loop iteration. B already has the fictional Pro grant, and the superuser session still bypasses RLS to create the cross-tenant row.
- **Unchanged.** The migration, the ACL assertions and the anon checks are unchanged. Test-only change.

## 2026-12-03 — Applied to production; live catalog differences adjudicated

- **Applied** `20261203000000_movo_client_database_permission_hardening` to production (project Movo) on the owner's request. Its own assertions passed: RLS was on for all five tables, signed-in owners kept full read/write, and `service_role` privileges did not change.
- **Verified afterwards** with a catalog query:
  - `anon` has no privileges on `payment_attempts`; before, it had all of them.
  - `authenticated` has SELECT/INSERT/UPDATE/DELETE only on the five tables.
  - The recorded migration version is `20261203000000`, matching this file.
- **Why the gate held:** the catalog gate reported `public` differences between the committed production snapshot and the disposable replays. Each was checked against production and recorded in `supabase/tests/client_acl_live_adjudication.json`, with the exact key, the side it may appear on, and a reason:
  - The five table privilege sets this migration fixes.
  - `financial_accounts` (id, user_id) uniqueness: same columns, different object name.
  - `record_loan_event` / `record_receivable_event`: whitespace-only body differences.
  - The service-only legacy `log_automation_transaction` overload.
  - The platform-managed `rls_auto_enable`.
- **Rules derived from each replay, never from production:**
  - `pgcrypto` routines that the bootstrap installs into `public`; production keeps them in `extensions`.
  - NOT NULL constraints that only PostgreSQL 18 records in its catalog.
- **What still fails:** any other `public` difference, which the gate now also prints. The full unfiltered delta is still kept as the artifact.
- Branch note: this work moved from `staging/movo-client-acl-20261203` (#367) to `staging/movo-client-acl-20261203b`. On the old branch, a commit that removed stray Python bytecode lacked its documentation, which fails the per-commit documentation gate, and the repository forbids rewriting pushed history. The content is identical apart from this note.
