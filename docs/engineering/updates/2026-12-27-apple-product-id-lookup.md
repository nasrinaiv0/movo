# Trace MOVO Gold Monthly without changing Apple records

27 December 2026 · Codex · branch `diagnostic/apple-gold-monthly-20261227`

## Owner brief and scope

The owner reported that App Store Connect rejects `com.nasrinai.movo.pro.monthly` as already used, despite no visible Gold Monthly product in MOVO's current group or In-App Purchases. Preserve the original identifier, current group, other products, Android and all billing logic. No support escalation or new identifier requested.

## Implementation and safety

- Separate manually dispatched GitHub workflow, using the existing protected Apple environment, owner check, current-main check, pinned actions, and existing paginated read-only API client. The PR test job receives no Apple secrets.
- Enumerate apps visible to the team API key, each app's subscription groups and subscriptions, and In-App Purchases. Exact match only; report owning app, group, product record, status and duration/type. No raw response bodies, tokens, credentials or unrelated product details. Any failed lookup or missing expected MOVO identity marks the result incomplete.
- No Apple mutation, signing, upload, app release, payment or schema change. A no-match result is not proof that an identifier is available: deleted/reserved records and inaccessible apps may not appear through the public API. No live query has run yet.
- Approval and merge remain separate; after review, the configured owner can dispatch the diagnostic on current reviewed main. Existing build workflows are unchanged. Rollback: revert the diagnostic-only files and documentation; no external rollback is needed.

## Verification before commit

- Node 24.24.0: four isolated fixture tests passed (cross-app and purchase match, no visible match, partial access, malformed record and missing MOVO identity).
- Python 3.12: parsed workflow YAML; confirmed main-only live job, protected environment, owner/current-main check and no Apple secret references in PR test job.
- No UI, native or billing runtime changed. Hosted PR checks and independent review pending. The live Apple search awaits an approved merge and owner dispatch or other explicitly authorized secure execution.
