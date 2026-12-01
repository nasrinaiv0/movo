# Offline calendar acceptance repair

## 2026-12-01 — PR #365 offline acceptance calendar rollover (before commit)

Baseline 371bd7bcdd6c6d23a3bd70183dda1272d1e3c1eb. December 1 hosted failures in AppOfflineFirst.test.js (PR #363 AAB run 46545302623; PR #365 Phase 1 46545327913 and hybrid 46545328339). Log explicitly shows default current billing cycle Dec 2026 and fixed November Bakery/Jollibee fixtures filtered out; Grab is recorded in December. Three affected end-to-end tests now select All through the actual billing-cycle control and assert that choice before checking historical records. Preserve all original financial write, CAS/tombstone, import, explicit sync consent, balance and idempotency assertions; no test removed, no date or production filtering change. Fresh exact-head CI required. No merge, production activation or signing.

