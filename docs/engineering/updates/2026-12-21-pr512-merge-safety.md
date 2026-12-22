# PR #512 — merge-safety remediation

Date: 2026-12-21. Branch: `fix/testflight-1-0-25-20261220`. Investigated head: `c1e8b769227d384ee8402209677392e1a23fbbf7`. Scope: isolated code and tests only. No production deployment, migration, credential, App Store/Play delivery, merge, branch-protection or release-gate change.

## Findings and implementation

1. P0: a paused offline financial-account write could finish after an A-to-B account switch and enter B's visible/durable ledger. Bind the originating operation to provider login, owner and generation, explicitly tag the originating owner, keep the previously admitted owner's durable journal, and stop stale projection, QR and receipt follow-up. Apply guards to adjoining budget, archive, card, chat, inbox and CSV paths.
2. P1: a second provider login for the same owner could be mistaken for access-token refresh. Compare the JWT provider session identifier (local generation hint only; not authentication). Invalidate stale confirmations, data and callbacks on replacement; preserve ordinary token rotation and the server's live-session checks.
3. P1: confirmed preference writes updated the merge ancestor only in memory. Persist working values and acknowledged ancestor together in the existing owner-scoped snapshot; mirror the ancestor in the offline workspace, retain it through local edits, and prefer it on restart. Preserve unsent local edits even when acknowledgement and UI edits share a React batch. If a remote preference read is deferred during CAS, do not certify its version marker; recheck after CAS settles.

## Regression evidence and review

The first three tests failed on the unchanged implementation for their intended reasons (old confirmation still visible, foreign record projected, and stale preference ancestor). They passed after the initial fixes. The independently identified delayed-budget projection and same-batch CAS working-value regressions also failed before their corrective changes. Restart test covers a second device deleting a previously acknowledged subscription. Storage tests cover per-owner ancestry and a failed atomic write. The independent reviewer rechecked source and reported the direct owner-isolation fixes resolved; their subsequent review identified the same-batch reference and deferred-refresh concerns, addressed as above. Final independent re-review: no remaining merge-blocking finding in the corrective diff, conditional on test and hosted release verification. Formal GitHub approval is separate and not granted by this review.

Initial full suite in the sandbox's America/New_York timezone failed multiple date-dependent fixtures; the dashboard failure was reproduced on unchanged c1e8b76 (October 1 Philippine fixture becomes the previous month locally). Validation is rerun in UTC to match hosted Linux CI; assertions unchanged. Sandbox Node 24.24.0, repo requires Node 26 in CI, so hosted exact-head build remains authoritative.

Final isolated results (UTC): 344/344 Jest suites, 2,591/2,591 tests, including all added owner, restart, CAS and deferred marker regressions; 8/8 native security contract assertions also passed in a separate targeted run. TypeScript passed. Optimized web compiler (CI=true) passed; postbuild prepared offline app shell and unstamped local release evidence. Prebuild Node checks passed (16/16), OTP email safety check passed. Python: 127 unittest cases, 124 passed and 3 skipped because they require macOS; wearable static contract passed 12 checks. All changes passed git diff --check. No signing or production deployment was performed.

Known separate pre-existing issue: custom sticker CAS sends the captured local list rather than merging concurrent remote sticker updates, requiring an explicit conflict/deletion policy and separate regression before an unconditional release recommendation. Storage refusal cannot guarantee a new durable acknowledgement; syncing is held and a persistence warning is raised. TestFlight physical device workflows and production database state cannot be inferred from local mocks.

## Release gates — not waived

- Keep PR draft, no merge or new review approval.
- Require fresh exact-head GitHub checks, independent human/owner approval, READY exact-head Vercel preview and protected preview verification.
- Require approved isolated migration rehearsals and migration/compatibility evidence before any production changes; do not apply production changes without approval.
- Native iPhone/iPad and Android store/device regression, signing, compliance and promotion gates are unchanged.
- No new UI design or artwork; UI regression is against actual mounted React screens with fictional data, not a new hosted preview.
