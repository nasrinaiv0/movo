# 2026-12-14 — Reconcile #441 after #440

## Purpose
Preserve Quick Add, native iOS glass, seasonal scenery, plans and sheet focus, and frosted header. Integrate the original Apple Wallet parser, logging API, tests, documentation and catalog without rewriting financial logic.

## Evidence
Reproduced all eleven original Wallet locale blobs and all four input version hashes. Regenerated all eleven combined full dictionaries with 3,548 keys per language in catalogue order, version `f194d6f9e353`. Reused original parser, API, UI, tests and catalog blobs without changes. Preserved prior CSS, native code and documentation. Hosted CI and real iPhone Wallet validation remain required; no test execution or physical-device acceptance claimed here.

## Security and data
No production promotion, database migration, entitlement change or branch-protection modification. Existing security and duplicate-prevention implementation retained.

## Rollback
Revert this PR after merge without reverting prior frontend changes.
