# MOVO Shortcuts and Siri reviews

2026-12-15 · Codex · `feat/ios-shortcuts-automation-20261215` · base `a770b806ce44b889a91e053d3861a2a8de047e3f`

## Owner request and scope

Expand phone automation, especially for iOS 27.3. Keep the review path available to users of earlier supported iOS releases and keep the existing authenticated background path separate. See [the action and trigger guide](../../secure-phone-automation.md) and [Apple SDK requirements](../../APPLE_SDK_INTEGRATION.md).

- `ios/App/App/MOVOAppIntents.swift`, the Xcode project and `MovoNativePlugin.swift` provide seven locally authenticated foreground actions. The original expense intent keeps its identifier. Income, transfers, spoken transactions, Apple Pay purchases and payment alerts open an editable draft. A destination action opens the scanner, schedules or automation settings. The iOS 27.3 SDK enables three structured `ToolIntent` conformances for the Siri AI Developer Preview.
- `src/lib/useShortcutInbox.js`, `shortcutDraft.js`, `src/components/ShortcutReview.js` and `src/App.js` consume the one-shot request after unlock. React verifies the current owner and plan, limits currency choices, refuses stale or archived accounts, and uses the existing Save and duplicate checks. A draft has its own form state.
- `src/components/AutoLogSheet.js`, `ShortcutPreview.js`, `src/lib/shortcutSamples.js`, `autoLog.js`, `src/App.css` and the translation catalogs provide a local tester with editable fictional inputs and all twelve interactive or automatic prompt variants. Only the separate Copy key action copies credentials.
- `src/lib/automationInputs/`, the original `api/_lib` entry points, `api/log.js` and `Dockerfile.cloud-run` share the parsing rules across local reviews and the API. The server filters unconfirmed notices before creating review records and requires a transaction ID and duplicate flag before returning a success message.

## Data and security

No schema, grants, billing, auth provider, store configuration or production environment changes. The bridge keeps one request in memory for at most 120 seconds. Notifications carry no fields. A new owner discards the previous request. The tester uses no API, clipboard or persistence. Native reviews never invoke background logging, even with Log without asking enabled. Only the existing separately configured background workflow uses the bearer credential and review inbox. A malformed persistence response asks the person to check their ledger before retrying.

## Evidence before commit

- Node 26.15.0, `CI=true npm run build` passed 15 prebuild tests, translation generation, type checking, 2,340 Jest cases in 327 suites, optimized compilation and offline asset generation. The first full run exposed unlocalized sample input literals. Fixed by separating parser fixtures and exact action metadata from translated UI labels.
- The final focused rerun passed 224 cases across ten suites, including the three additional source-contract checks. Coverage includes stale callbacks and account switches, masked previews, alert rejection, credential isolation, missing database confirmations, and the real React Save flow with a signed-in fictional account, plan checks and offline fallback.
- `node scripts/check-ios-release-readiness.cjs`, its Node test and `git diff --check` passed. These are source-level checks.
- Rendered actual components in isolated Chromium at 360 × 740 and 768 × 1024 in light mode and 430 × 932 in dark mode with the separate scrollbar stylesheet from #447. Inspected the phone screenshots. All six source examples and a spoken transfer rendered, ambiguous speech was rejected, visible controls fit the sheet, and dismissal made zero saves. Network capture saw no external or API request. No real data was used.

## Remaining gates and rollback

Run current-head CI including Cloud Run, native iPhone and iPad builds and independent review. GitHub's preceding main build used Xcode 26.6 and the iOS 26.5 SDK. It cannot validate the new 27.3 API or Siri discovery. Verify device unlock, App Lock, cold start, simultaneous actions, expiry, duplicate review, cancellation and account changes on supported physical devices. Test Siri tools using eligible development or internal TestFlight builds only. No signing, distribution or real transaction was attempted. Revert the PR as a unit, including the shared parser copies and image packaging, to restore the prior expense-only entry point.

## Follow-up on PR #448 — Cloud Run image

Codex investigated the [first container smoke failure](https://github.com/nasrinaiv0/movo/actions/runs/49442545494/job/152195373231) on `2c5ae4f`. The first Dockerfile copied the three shared parsers into `/app/src`, violating the runtime source exclusion. The corrected image copies only the three implementations over the matching API wrappers at `/app/api/_lib`. Added `api/_lib/payment.js` and changed `api/log.js` to use that path in both environments. The container smoke test keeps the existing `/app/src` exclusion and exercises the public handler's method check and the private helper's HTTP denial.

The local pinned Linux/amd64 image build and read-only non-root smoke passed with the system CA mounted temporarily for npm. TLS verification stayed enabled. A separate staging test loaded all three implementations without the web source tree. The Cloud Run configuration test and 144 API, alert and draft cases passed. Before this packaging-only correction, an isolated combined tree of #447 and #448 passed 15 prebuild tests, 2,343 Jest cases in 328 suites, production compilation, and Chromium keyboard, wheel, touch and standalone-page checks. No auth, schema or deployment changes. For rollback, revert the complete feature and packaging changes together. Hosted checks on the updated head and independent approval are still required.

## Follow-up on PR #448 — Transaction context and dictation

Codex added optional currency codes and original dates to the four structured actions in `MOVOAppIntents.swift`. The review in `src/lib/shortcutDraft.js` checks known currencies, calendar validity and the existing date window, and filters eligible accounts. The shared `automationInputs/numberWords.js` uses the chat vocabulary with stricter checks for spoken amounts in `voice.js`. It ships alongside the other three private API helpers in the container. The existing chat entry point still exports the original converter. The phone automation guide documents examples and limitations.

All 264 focused tests in twelve suites, the iOS source readiness check and whitespace validation passed. The tests cover invalid dates, currency mismatches, spoken transfers, Filipino and English amounts and ambiguous expressions. No records, credentials or device identity are persisted by these additions. Hosted native builds and physical-device checks remain outstanding. Revert this follow-up together with its runtime copy to restore the previous parameter list and parser.
