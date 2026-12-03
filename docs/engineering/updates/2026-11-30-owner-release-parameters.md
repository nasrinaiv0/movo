# Owner release parameter management — 2026-11-30

Baseline: f1683240d08164a745cb5ec448a55b65cc446fbc. Contributor: ChatGPT. Separate owner-authorized draft PR; no merge or production activation. Open PRs #348, #349, #352, #361 and #362 inspected. #362 also edits OwnerBranding and branding API; reconcile both behavior sets and re-run acceptance before either merge; do not discard its voice/readiness fixes.

## Implemented
- Reuse owner allowlist, verified AAL2, recent TOTP, immutable approved art, fixed repo/workflow, reviewed main SHA and existing private bucket. Prepare is read-only and returns exact source, artwork, platform, calculated version and baseline freshness. Explicit confirmation is revalidated server-side; no auto dispatch.
- Standard repository icon and approved seasonal Android builds; iOS unsigned and store-artifact-only remain available. Android reservations are globally unique in private storage across source/artwork; a failed/ambiguous request consumes its number. Never retry the same request.
- Use a manually verified high-water mark (all Play tracks, drafts, uploaded APK/AAB history and pre-existing reservations), not a guessed or live provider value. Google Play bundle list requires an edit ID; this PR deliberately creates no Play edits or upload credentials. Missing/future/stale baseline or exhausted version blocks. Signing job checks protected baseline and verifies supplied source SHA even for default art before dependencies or signing secrets.
- Manual direct GitHub dispatch remains possible and is not covered by Console reservation ledger. Coordinate manual builds with the release administrator and include every reserved/manual code in the verified high-water mark. Never upload an artifact without checking Play Console again.
- No new tables, dependencies, customer-data changes, signing secrets, live dispatch, publishing or store synchronization.

## Configuration (only after separate approval)
1. Check the maximum code in Play Console App Bundle Explorer and any previous manual/reserved builds. Set server-only MOVO_PLAY_VERSION_FLOOR (integer) and MOVO_PLAY_VERSION_VERIFIED_AT (UTC Unix seconds, e.g. date +%s); verify again within 24 hours. Set matching GitHub protected google-play-release environment variables. A zero floor is only valid for an independently verified never-uploaded app. Do not enable production to test.
2. Existing MOVO_BRANDING_REVIEWED_SHA must be the independently reviewed exact main head; keep the repo-scoped token server-only. Existing private bucket and deny policy must already be verified. Do not change environment reviewer/signing rules; keep Actions dispatch disabled until readiness acceptance.
3. Owner Console: select default/approved artwork, calculate parameters, inspect exact values and explicitly approve. Review GitHub protected environment manually; download only after verifying artifact signature, version, source, checksum and device acceptance. Publication remains a separate manual action.

## Evidence before commit
Eight exact-source V8 synthetic contract groups passed with minimal crypto, Buffer and AbortSignal shims; no real secrets/provider calls. This is not a Node runtime/build/browser result. Full local Git clone blocked by DNS. Committed Node tests and isolated browser fixture (320, 390, 768, 1280 px) for exact-head CI; actual rendered screenshots, full build, storage concurrency integration, environment protection verification, Vercel preview and independent review pending. No live Play high-water mark, native signing or publication verified.

## Independent Claude review required
Review server source pinning and stale confirmation, reservation atomicity and provider consistency, conservative handling of unknown outcome, private bucket isolation, manual-build coordination and protected signing floor. Review compact mobile padding, button/checkbox accessibility, text overflow, focus, light/dark and responsive rendering. Verify #362 compatibility and all CI artifacts. Do not self-approve or bypass gates.

### Follow-up before commit
Pillow inspection found the initial default reservation PNG marker contained a bad IDAT CRC. Replaced it with a generated 1×1 RGB PNG; Pillow verified the exact 69-byte replacement. Added Node chunk CRC regression. No actual asset, provider, or signing request was changed. Fresh exact-head CI required.
