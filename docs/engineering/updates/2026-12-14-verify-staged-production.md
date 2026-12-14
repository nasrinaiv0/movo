# Verify staged production and rollback independently

Codex · December 14, 2026

## WEB-GATE-14 · TESTED locally · No deployment

An approved preview does not establish which production artifact was built or which deployment is available to roll back. The existing workflow verified only a preview. It also trusted the environment name without checking the deployment policy. GitHub reports a single `main` branch, one required reviewer, prevention of self-review and no administrator bypass on December 14. Effective ruleset 29151264 requires one approving review plus strict GitHub Actions web and PostgreSQL 17.11 / 18 checks. It also blocks deletion and force pushes.

### Implementation

- `scripts/check-movo-release-ci.cjs:30` and its tests enforce the independent reviewer, selected-branches policy and sole exact branch. A tag named main, a wildcard, extra entries and administrator bypass all fail. The environment and policy endpoints use existing Actions read permission.
- `scripts/movo-release-evidence.cjs:141` and its tests validate the expected project, immutable URL or exact ID, canonical GitHub source and approved commit. The READY preview and staged production deployment each undergo a separate eight-file HTTPS check, including SHA-256, startup references, WebP dimensions, signatures and expected missing-file status. Requests reject redirects. The staged build must come from main. The public domain must resolve to a distinct READY rollback ID before and after verification and serve its commit publicly. No credential is sent to the public alias. A protected staged hostname uses the dedicated environment secret `MOVO_VERCEL_STAGED_BYPASS`. No preview secret is reused.
- `.github/workflows/verify-vercel-preview.yml` keeps manual dispatch from main, read-only permissions and environment review. The optional `production_deployment_id` runs the staged checks. A preview-only result explicitly prohibits promotion. Both paths recheck current main, environment and all four workflows after the HTTP checks. No deploy or promote command.
- `docs/engineering/movo-release-gates.md` documents the Git preview path, alias verification, approval, promotion and rollback.

### Verification

Isolated Node 26.14.0 checkout based on `e672516781a16da35673bfe47f7f0bacc2ba1a02`. Missing staged checks, mismatched public evidence and a missing final gate were observed as failing regression tests before the fixes. The final runs exited 0.

- `node --test scripts/check-movo-release-ci.test.cjs scripts/movo-release-evidence.test.cjs` (25)
- `node --test scripts/check-ios-release-readiness.test.cjs scripts/build-offline-worker.test.cjs scripts/serve-movo.test.cjs scripts/withdrawal-qr.test.cjs` (24)
- `node --test scripts/check-app-store-rights.test.cjs` (3)
- `python3 -m unittest discover -s scripts -p 'test_*.py'` (39), `python3 scripts/test-pr274-migration-plan.py` (11), `python3 scripts/security/test_historical_migration_equivalence.py` (5)
- `node scripts/check-ios-release-readiness.cjs`, `git diff --check`

The real `node scripts/check-movo-release-ci.cjs e672516781a16da35673bfe47f7f0bacc2ba1a02` exited **1** on [iOS 49136198613](https://github.com/nasrinaiv0/movo/actions/runs/49136198613) after accepting the effective rules and environment. Web, finance and unsigned Android were green. No protected workflow was dispatched on this failed SHA. A local source check or a passing PR cannot override this result.

### Deployment evidence and limits

The Git integration produced READY preview `dpl_5Gc4KqU92GFgvv8beZuxEKXCMKNc` after a normal push to the preview branch. The initial preview injected 163 extra HTML bytes from the feedback toolbar. Disabling the toolbar only on `preview/movo-acceptance` kept the original strict hashes. The new preview and staged production `dpl_HdKDrZmxntC2pDPYQCPA7f8so7ss` had identical manifests for e6725167 and matching startup HTML. Protected HTTP inspection passed for six text files, WebP types, sizes, signatures and 404 responses. The connector decodes binary responses as text. Only the protected verification job with raw bytes can provide the remaining evidence for those candidates.

On December 14 the public domain still resolved to `dpl_8K3TBKLaLRsFQfcUXzkFY1BciKD5` at `6febd31f317e8cf504d2fee2f434811f31258c22`. A public HTTPS GET of its manifest and eight assets found matching SHA-256 values. Both WebPs matched Git exactly (144,368 and 146,404 bytes). The missing-asset probe incorrectly returned 200 HTML. No alias was changed. No modification to production, customer UI, database, release settings or authorization is part of this PR.

### Remaining work and rollback

Require independent review. On a green main commit, create fresh immutable candidates from that SHA, verify the environment secrets using the protected workflow and retain the signed-off evidence. For protected staging, provision the additional credential through the environment without sharing its value in chat or a PR. A fresh promotion approval must identify the same SHA and staged ID. No automatic promotion, signed store acceptance or rollback rehearsal is claimed. Revert the verification change through review if necessary and hold promotion pending equivalent evidence.
