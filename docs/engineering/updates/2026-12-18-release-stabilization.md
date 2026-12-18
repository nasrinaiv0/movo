# MOVO release stabilization · 2026-12-18

Codex · fix/movo-release-stabilization-20261218 · HOLD on Web, iOS and Android. Evidence below predates the candidate commit. See the draft PR for immutable head, CI and preview links. No production write, deployment, billing changes, store signing or submission.

## Source reconciliation

Fetched main 24a1b0941cc5ac9f0ad0171eac7bca24bc9d276e including #483. Applied these patches in order by three-way patch application without merging branches. No conflicts. Original heads and their independently checked READY Vercel deployments follow.

| PR | Head | Vercel ID | Change |
|---|---|---|---|
| #484 | 87ea2683163c0a604a1f5bb8c4c9b69110cd976c | dpl_9nQpQSUTHP5RUFAhFziNBpD8ehEp | Default Android sequence, manual override and protected signing |
| #481 | b36a42fa0b63cc2c79a6c8bc845dd988a1221d82 | dpl_2PXVc5aAJTuJHTF5bxRpHaLD8xuw | Store disclosures, plan layout, support page, preflights and rights |
| #482 | 45ff6736fb15b276dd8f493e54841e76143bbc2d | dpl_75BitumRcNr54V5NAKNUuxyKZXwK | AI consent, moderation, reporting candidate and simulator fixture clock |

Use this combined PR once after checks and authorization. Retire the originals only after comparing final trees. Do not stack their changes again. Preserve the imported engineering updates, localization, native glass and all automated gates. AGENTS.md, CLAUDE.md and docs/PR_WORKFLOW.md assign the remaining engineering to Codex. No additional Claude review or handoff. Required attestations remain independent.

## Findings, fixes and adversarial checks

- P0 #47 · api/nasrinai/chat.js accepted contradictory scope labels, could accept an unscoped answer based on a nested marker and could hand off after a denial. Require consistent answer scope, block rejected or malformed replies from redispatch and validate returned user and conversation IDs before use. api/nasrinai/voice-stream.cjs rejects conflicting audio or multiple completions. src/lib/aiFallback.test.js and nasrinaiApi.test.js inject foreign canaries, spoofed responses and failed authorization. Eleven synthetic failures before repair. No evidence of a live leak. Obtain redacted two-account and two-project traces, including provider retrieval, consent revocation, session changes, fallback, retention and deletion. A provider scope string alone cannot prove these controls.
- P0 #143 · api/log.js performed a read followed by an unconditional upsert. A retry could reset active or transfer a concurrent claim. Insert once and allow only metadata updates conditioned on hash, user and active status. src/lib/automationApi.test.js covers the first claim, retry, foreign, revoked and lost claims. All five failed before repair. Two additional fixture failures came from carrying a prior update into a later read. Scoped the mock to one query.
- P0 #143 · an RPC credential check can precede a deduplication wait. supabase/migrations/20261218011712_lock_active_automation_device.sql rechecks at event and inbox insertion with an invoker trigger and FOR SHARE through commit, excluding a simultaneous non-key revoke. No client execution grant. Added revoked and foreign write checks in supabase/tests/automation_dedup.test.sql and registered the candidate in scripts/test-finance-rpc-isolation-local.py. Require both disposable PostgreSQL 17.11 and 18 jobs, including the chronological ACL differential. Verify concurrent revoke timing before rollout. Never replay historical timestamps based on file names alone.
- P1 UI · scripts/ui-qa/guest-screens.cjs timed out after nine screens because it assumed direct phone navigation. Exercise the real center button, both quick actions and the desktop link. No extra header, animation, design override or bypass. See [Home](evidence/2026-12-18-stabilization/320-light-Home.png), [NasrinAI](evidence/2026-12-18-stabilization/390-dark-NasrinAI.png), [Planning](evidence/2026-12-18-stabilization/768-light-FinancialPlanning.png) and [Wallet](evidence/2026-12-18-stabilization/1280-dark-Wallet.png). See [store changes](2026-12-17-store-checks.md) for plan comparisons.

## Local evidence

Isolated Linux, Node 26.14.0, locked npm ci --offline --no-audit --no-fund. Successful commands below exited 0.

- npm run build · public API validation, 16 Node tests, translations, typecheck, 336 suites and 2,491 Jest tests, optimized 548.58 kB JS and 136.14 kB CSS gzip, 317 shell assets. Unstamped local build only.
- npm test -- --runInBand with automationApi.test, aiFallback.test, nasrinaiApi.test, nasrinaiTranscription.test and voiceStream.test · 152 passed, included above. Separate --roots api --testMatch '**/*.test.js' · 43 in four suites.
- npm run audit:production and npm audit · zero known vulnerabilities. Tracked-file git grep for private keys, provider keys and JWTs matched encoded OCR bundles and synthetic billing fixtures. No confirmed credential. Limited pattern coverage, no history certification.
- python3 -m unittest discover -s scripts -p 'test_*.py' · 42. python3 scripts/test-ios-simulator-smoke.py · 60. python3 scripts/apple-release/test_release.py · 14. python3 scripts/test-wearable-contract.py · 12 static checks. node scripts/check-ios-release-readiness.cjs and node scripts/check-store-compliance.cjs --lint passed. Native, release evidence, Play numbering, Apple, compliance, rights, moderation, server and branding node --test suites · 130 passed. No store credential used.
- npm run build:app-store and node scripts/ui-qa/store-plans.cjs · eight browser cases. node scripts/ui-qa/guest-screens.cjs · 160 rendered synthetic cases across 320, 375, 390, 430, 768, 1024, 1280 and 1440 px in both themes. Guest coverage cannot certify authenticated journeys, native assistive technologies, reduced motion on device or store billing.

## Hosted evidence and release decisions

- Read-only metadata on cjsjmorqvuvvwbfyztiz · 64 migration records, 67 public relations with RLS, 36 without policies and without client grants, 50 noninternal triggers, 91 routines. All 17 authenticated-callable definer routines reference auth.uid() and pin a path. No anonymous execution of those routines or dynamic EXECUTE found. This catalog check does not prove correct business authorization. The advisor still reports leaked-password protection. Enable and verify in Auth settings. No policies were relaxed.
- docs/store-compliance/check-store-schema.sql found seven missing components in the reporting candidate, including movo_ai_moderation_access, movo_ai_report_rate, movo_ai_reports and the moderation action, prune, report and reportable turn routines. Do not enable reporting before a separately authorized migration, schema comparison, staffed moderation, purge verification and retention review. Keep both security issues open.
- Public production probes · root 200 with CSP and HSTS, support.html 404. Unauthenticated AI request 401, untrusted origin 403. Owner and friends returned 401, GET log 405. Sampled API responses had no permissive origin and used no-store. Public purchase configuration returned Apple disabled and Google enabled. No purchase attempted. Verify deployment secrets, current disclosures, support inbox and real store lifecycle independently.
- [iOS #481](https://github.com/nasrinaiv0/movo/actions/runs/50115544208) · initial iPhone job cancelled before its first step due to macOS ARM64 availability. iPad passed. Retried only failed jobs. No timeout or assertion change. apple-app-store-release exists, main only, bypass disabled. Verify Sign in with Apple, revocation, deletion/recreation, manifests, StoreKit purchase, restore, refunds, cross-device entitlement, signed TestFlight and App Store Connect metadata.
- Android · google-play-release allowed admin bypass and had no branch restriction. Owner must restrict to main and disable bypass. Verify minified release, automatic code above Play history, Google OAuth and billing including base plans, fallback, RTDN, expiry, binding and recovery on a signed internal track. Reconcile Data Safety, financial declarations, operator identity, rights and territory approvals in docs/store-compliance/README.md. Never infer upload approval from metadata lint or disposable keys.

## Rollback

Withdraw the draft before merge. After an authorized release, restore the prior verified web artifact and stop store rollout. Keep compromised credentials revoked, issue fresh keys, disable affected automation or provider routing if necessary and retain moderation evidence. A database rollback requires a reviewed forward repair after ledger comparison. Never delete history, undo consent withdrawal or re-enable an unguarded writer. Require fresh exact-main evidence before any subsequent release.
