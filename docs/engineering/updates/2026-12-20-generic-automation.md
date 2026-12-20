# Prevent ITMS-90626 in MOVO automation metadata

2026-12-20 UTC · Codex · codex/itms-90626-siri-descriptions · base 92f8e584

## Rejection and scope

TestFlight rejected build 1.0.24. The only rejected sentence was in `ios/App/App/MOVOAppIntents.swift`. The wallet action now reads “Use the transaction’s amount, merchant and card to prepare a payment record for review.” The action title and two alert choices also use generic wording. All seven actions, five shortcuts, eight phrases and three conditional tool conformances keep their identities. No native string tables, intent definitions or Xcode action data were checked in.

The shared `scripts/check-ios-release-readiness.cjs` gate runs before compilation in the existing GitHub and seasonal pipelines. `scripts/apple-release/intent_metadata.py` checks native text and associated translations, including catalogs and text or binary string tables. The unsigned Release rehearsal in `check_targets.py` and archive in `release.py` check generated action data. Unreadable or missing metadata blocks export. The build allocator in `preflight.cjs` uses 1.0.25 as a lower bound, still respecting higher workflow, upload, build and artifact history.

## Compatibility and media

- `src/components`, `src/lib`, Settings, Owner Analytics and the i18n catalogs use Wallet payment, Wallet alerts, Card issuer alerts and Voice shortcut. Regenerated locale files and updated the setup guide. The issuer preview accepts an explicit wallet payment marker as well as the original service name. Unrelated disclosures and original customer records remain unchanged.
- `api/log.js` and the shared payment helper normalize the new recipe and review link aliases before routing. Preserve the old source codes, legacy retry inputs for generated fallback merchants, authentication, confirmation, account matching and duplicate checks. Release the compatible API before distributing new recipes. No automatic migration, signing, upload, approval or production change.
- Refreshed the two tutorial captures, focus rectangle, captions and the affected portions of `public/movo-guide-v3.mp4` from isolated MOVO screens and fictional data. Replaced three lines with the existing offline Kokoro af_heart voice. Updated the exact SHA-256 in `scripts/check-app-store-rights.cjs` to `d22ecdc6f0db210e57d370f545373f98cc051eaff289109162f83afed513f2ff`. Full decode passed, both tracks remain 459.85 seconds. Media review still applies.

## Verification and rollback

Replayed the previous Swift file, then isolated the original description. The gate rejected lines 173 and 174 respectively. Synthetic tests cover another intent, titles, phrases, parameter copy, localized strings, generated descriptions, failure before export and build-number collisions. Both the old and new API inputs use the same retry keys.

Passed 2,520 Jest tests, 125 Node tests, 140 Python tests, TypeScript, iOS source readiness, store metadata, asset checks, App Store web compilation, Capacitor sync, 52 web asset checks, both disposable project layouts and 12 wearable checks. Inspected real English automation renders and guide frames. Chromium passed the 40 automation combinations and all 24 guide combinations.

The Linux workspace cannot run Xcode. Three macOS-only tests, Xcode extraction, device automation, hosted CI, independent review and a fresh authorized main delivery remain. The SDK warning is separate. No workflow, environment, secret, certificate, dependency or SDK change. Before rollback, suspend delivery, keep the build floor and compatible API aliases for installed shortcuts, and revert the guide and its digest together. Never resubmit the rejected copy.
