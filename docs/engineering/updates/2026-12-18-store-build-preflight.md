# Apple and Google Play build checks

18 December 2026 · Codex · [PR #492](https://github.com/nasrinaiv0/movo/pull/492)

The [Play job](https://github.com/nasrinaiv0/movo/actions/runs/50305860440) exhausted its 25 polling intervals. The [iOS workflow](https://github.com/nasrinaiv0/movo/actions/runs/50305762113) later passed. The [Apple production job](https://github.com/nasrinaiv0/movo/actions/runs/50234206157) reported missing independent review material. The initial iPhone job on 80756aa never acquired a runner. GitHub retried it after the capacity cancellation.

## Changes

- Apple and Google Play now use the same initial allowance of 30 two-minute intervals for pending checks. Apple reserves 65 minutes for the initial step and 160 minutes for the full job. Completed failures and missing checks remain terminal. Final provenance checks before signing or delivery never wait.
- Apple reports review, rights and configuration gaps before deciding whether to poll. It checks provenance once even if inputs are missing.
- Play checks the candidate, evidence records, signature file and reviewer key presence before polling. The early step receives only the boolean reviewer key flag. After CI the original independent signature check still runs with the public key. Only that check can emit reviewed version history. The upload certificate and signed payload checks remain required.
- The two PRs added entries at the same line in the progress register. Keep the mobile entries together after the existing iPad entry so [#490](https://github.com/nasrinaiv0/movo/pull/490) can remain independent.

## Verification and release boundary

Node 26.14.0 passed 74 release tests, including delayed CI, immediate rechecks, missing evidence, settings flags and tampered history. Python passed 67 simulator, 14 Apple release, 5 Play bundle and 3 Android Gradle wrapper tests. The disposable JDK 21 signature test accepted the expected signer and rejected unsigned, wrong or absent pin, unsigned additions and tampering. The iOS source contract passed. No UI changes.

Before production, complete Apple rights, regenerate the candidate worksheet, obtain independent signed review evidence for both platforms and check the public key in each protected environment. Confirm Play history and the registered upload certificate. See [review instructions](../../store-compliance/IPHONE_REVIEW.md) and [Play requirements](2026-12-18-mobile-release-verification.md). Only dispatch a protected build with owner authorization. No credentials, review decisions, releases or store submissions changed.

To roll back, revert this preflight change as a unit through review and regenerate the worksheet for the resulting candidate.

## Play workflow order follow-up

18 December 2026 · Codex. [Build Test AAB](https://github.com/nasrinaiv0/movo/actions/runs/50347878518/job/155317139117) on 78e5f25 failed the version reservation contract because the settings step referenced the keystore presence flag before the version check. Restored the signing settings step after version verification and retained its diagnostics when review fails. The early review step reads only the public key presence flag and committed files. The full signature verification still precedes version processing. Changes to the settings script now trigger the test bundle workflow.

The unchanged reservation contract passed on Node 26.14.0 alongside the expanded release suite, 122 tests total. A temporary integration with #490 passed all 18 owner, OCR and shortcut tests on the preceding commit. No store credentials used. Hosted tests pending. Revert the preflight commits together if necessary.

## iPhone Welcome dismissal

18 December 2026 · Codex. The [iPhone rerun](https://github.com/nasrinaiv0/movo/actions/runs/50317213138/job/155314620357) on 80756aa reached the synthetic guest flow. The full XCTest artifact records a Skip tap at 35.10 seconds and the same Welcome screen at 80.89 seconds. The screenshot and accessibility tree show an enabled Skip control. The trace does not establish why the first tap had no effect.

Wait for the WebView button frame to settle and require dismissal. Only the unchanged Welcome screen with a hittable, enabled Skip control can get a second tap. Preserve the outer deadline and all consent, planning and entitlement checks. A stuck sheet fails. Added a native test for first tap, second tap, screen change and persistent failure. All 68 host simulator tests passed. Hosted XCTest remains required. Revert the Swift and host test changes together if necessary.

At 6d81a99, the [test AAB](https://github.com/nasrinaiv0/movo/actions/runs/50348324152) verified 1,686 assets and disposable signing. [Native Android](https://github.com/nasrinaiv0/movo/actions/runs/50348324133) and the [R8 experiment](https://github.com/nasrinaiv0/movo/actions/runs/50348324113) passed. A temporary combined checkout of #490 and #492 passed web compilation, 2,511 app tests and 180 Chromium layouts. Inspected the 320px holiday and 390px light screenshots. No signing credentials or production changes.
