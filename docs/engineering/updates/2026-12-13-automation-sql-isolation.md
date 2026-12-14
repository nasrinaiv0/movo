# Automation retries and inbox isolation

Codex · December 13, 2026

## DB-13 · TESTED in isolation · No deployment

Three automation regression files were missing from the finance CI runner. All three failed with SQLSTATE 42501 (`sign_in_required`) when executed against all 65 migrations on e672516781a16da35673bfe47f7f0bacc2ba1a02. Their old fixtures created ledger entries without the identity expected by the hardened ledger. Adding a service fixture allowed the two logging suites to run. The inbox then saw zero rows because the isolated `auth.uid()` reads `request.jwt.claim.sub` separately from the claims object.

- `supabase/tests/automation_dedup.test.sql` and `automation_transfers.test.sql` set up synthetic accounts and short-lived plan grants, exercise the RPCs with the restricted service role and keep the manual-entry fixture separate. They check retry identity, source and account distinctions, ownership, revoked tokens, limits and invalid transfers.
- `supabase/tests/automation_inbox.test.sql` verifies default-off Google Pay and device-specific opt-in, then switches between two authenticated identities, anonymous access and the trusted writer. It checks resolution, tamper resistance, retries and the cap. The API still controls Google Pay eligibility.
- The three tests use null-safe comparisons for returned fields. SQL `IF` previously ignored unknown results when a field was missing.
- `scripts/test-finance-rpc-isolation-local.py:704` runs these tests on both PostgreSQL CI versions. No migration, live billing grant, production query of user records, privilege change or customer-facing UI change.

## Execution

In an in-memory PostgreSQL 17.5 PGlite instance with pgcrypto, applied the existing synthetic bootstrap from the finance runner followed by all 65 migration files in lexical order. Each SQL file uses synthetic data and rolls back. The initial run of the three files failed. After fixture repair, deliberately removing the first duplicate flag from each logging result or nulling the second inbox ID in disposable test copies passed unexpectedly in all three. After updating the assertions, all three negative controls failed with the intended P0001 assertion. The unmodified test run exited 0 with 16 passing suites.

```text
client_database_permission_hardening   database_final_hardening
referral_erasure_guard                 service_ledger_write_fence
automation_dedup                       automation_transfers
automation_inbox                       security_definer_tenant_isolation
hybrid_sync_operations                 transaction_mutation_integrity
scheduled_log_occurrence_guard         atomic_scheduled_log_operation
scheduling_client_grants               owner_app_studio
ai_financial_consent                   nasrinai_chat_isolation
```

Other commands exited 0.

- `python3 -m unittest discover -s scripts -p 'test_*.py'` (39 tests)
- `python3 scripts/test-pr274-migration-plan.py` (11)
- `python3 scripts/security/test_historical_migration_equivalence.py` (5)
- `python3 -m py_compile scripts/test-finance-rpc-isolation-local.py` and `git diff --check`

## Hosted compatibility check

Compared the public metadata projection in `supabase/tests/client_acl_catalog.sql` against the read-only hosted PostgreSQL 17 catalog for MOVO. The 1,465 hosted public fingerprints matched a second, single-statement digest of sorted key/value pairs. Of those, 1,461 matched the fresh replay exactly, including all 544 columns, 417 constraints, 217 hosted indexes, 77 policies, 68 relations, 50 triggers and one sequence. Of 91 public routines, 87 matched directly. The remaining four fingerprints match the prior reviewed hosted values in `client_acl_live_catalog.json`. Reasons in `client_acl_live_adjudication.json` cover loan and receivable formatting, the legacy automation overload, and the hosted RLS helper stub. The disposable replay also has 36 public pgcrypto functions and a redundant account ownership index. The matching hosted composite constraint is present. No unexplained discrepancy in this projection. This comparison does not reconstruct every historical migration or test real customer traffic.

## Remaining checks and rollback

Review both native PostgreSQL 17.11 and 18 runs on the PR and the resulting main commit, including concurrent writes. In-memory runs do not certify hosted concurrency. No hosted replay is authorized. Revert this test-only change through a reviewed PR if necessary. Treat missing coverage as an open release risk.
