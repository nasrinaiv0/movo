# 2026-12-14 — Reconcile #435 after merged Quick Add and native dock

## Purpose
Preserve merged Quick Add, native iOS glass, seasonal scenery, plans table, sheet focus and close controls. Append the original plans CSS after the original Quick Add CSS without rewriting either.

## Evidence
Reproduced 33 exact original locale blobs (merged Quick Add, plans-only and Wallet-only) and all four input version hashes. Regenerated the 11 full dictionaries with Quick Add and plans rows in catalogue order; cache version `a25a0e0a3fbe`. Retained the original plans sources, tests, catalog and documentation. Exact CSS suffixes and progress histories preserved. Hosted CI and physical-device acceptance remain required; no test execution claimed here.

## Security and data
No production promotion, database migration, entitlement change, or branch-protection modification. Existing native and billing code preserved.

## Rollback
Revert this PR after merge; do not revert already-merged Quick Add.
