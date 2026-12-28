# MOVO mobile release and simulator checks

27 December 2026 · Codex · `fix/mobile-release-ci-20261227` · [main e5b7f841](https://github.com/nasrinaiv0/movo/commit/e5b7f841eb71dd42680edbf06fa17dadb9012a1b)

## What stopped

- [Android v229](https://github.com/nasrinaiv0/movo/actions/runs/52046599867) stopped before number allocation and signing. The required [iPad job](https://github.com/nasrinaiv0/movo/actions/runs/52030870345/job/160876764644) had no runner and zero steps. GitHub reported that a hosted runner never acquired it. Phase 1, finance, native Android, web production verification and iPhone passed. The retry targets only that iPad and its dependent check.
- On the preceding commit [iPad XCTest](https://github.com/nasrinaiv0/movo/actions/runs/52023594018/job/160853366644) opened a synthetic payment URL. The WebView returned in 1.17 seconds. The recording and final accessibility tree show Home throughout the remaining wait, without the Platinum offer. The ZIP digest matched GitHub. The recording does not identify exactly where the link was lost.
- The [Apple production request](https://github.com/nasrinaiv0/movo/actions/runs/52046638381) stopped before requesting a signing Mac. The 1.0.20 owner decision covers different source. Four Apple rights references, the candidate identity and ten independent store reviews remain outstanding. The [iPhone instructions](../../store-compliance/IPHONE_REVIEW.md#prepare-delivery-or-submission-separately) describe how to prepare them. No approval can be inferred from a signed download.

## Changes and review

- In `ios/App/App/SceneDelegate.swift`, register Capacitor's scene proxy before making the window visible. The installed SDK delivers cold URLs through a one-shot observer of the bridge's first appearance. Registering after presentation risks missing that event. Keep the normal warm URL path, OAuth handling, privacy cover and automation access checks. In `ios/App/UITests/MOVOAcceptance.swift`, capture the missing offer at failure. Keep the original URL, time limits, real offer, close button and forbidden Log assertions.
- `scripts/check-movo-release-ci.cjs` identifies an unassigned device from a cancelled job with zero runner ID, no runner name and no steps. Only the matching SHA and known job and step names are reported. A failed lookup preserves the original failure. The existing successful job, step, branch and environment checks still apply. No additional workflow permissions or automatic release retries.
- `scripts/apple-release/preflight.cjs` identifies owner-only entries from the open review lists and explains when to get the final fingerprint. No free-form reviewer data appears in the summary. See [release recovery](../../store-compliance/OWNER_RELEASE.md#resolve-a-hold). No changes to the two registers, signing, Apple Watch, delivery choices, Android numbers, app data or backend.

## Verification

The new host regression and two release scenarios failed before implementation. The updated tests in `scripts/test-ios-simulator-smoke.py`, `scripts/check-movo-release-ci.test.cjs` and `scripts/apple-release/readiness.test.cjs` exercise observer order, an unavailable runner, a real failed step, a different SHA, missing diagnostic data, historical owner records and independent reviews.

On Linux with Node 26, 151 release and readiness tests passed. Python passed 175 tests across Apple release, simulator, toolchain, evidence, diagnostics, harness and bundle verification. Three additional checks require macOS. All 18 wearable contract checks, TypeScript and the original-only App Store web build passed. On clean e5b7f841 the download and internal request record checks passed and the public request correctly failed. These checks neither sign nor deliver an app.

## Remaining checks and rollback

Check both hosted simulator families and the full PR checks on the exact revision. Obtain review and merge authorization, then verify the new main checks before starting a fresh release. Public delivery still needs candidate-specific evidence and separate authorization. No signing, upload or production change was attempted. Revert this commit through review to restore the original observer order, diagnostics and guidance.
