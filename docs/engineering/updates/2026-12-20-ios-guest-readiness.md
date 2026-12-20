# Wait for the first controls on a cold iOS simulator

2026-12-20 · Codex · base bd784213 · fix/ios-guest-readiness-20261220

In the [main iPhone job](https://github.com/nasrinaiv0/movo/actions/runs/50653258718/job/156299381657), XCTest found the WebView around 36 seconds. A single snapshot occupied 26 seconds. The failure screenshot at 82 seconds still shows a blank view. By the end of the recording at 121 seconds Welcome and Skip are visible. The log contains no guest action. The iPad passed.

In `ios/App/UITests/MOVOAcceptance.swift`, allow up to 120 seconds from WebView discovery for the initial poll, covering the observed 85 seconds with room for a slow snapshot. The first button shortens the remaining wait to at most 45 seconds. Neither disappearing controls nor repeated snapshots extend it. Subsequent screens retain 45 seconds each. Reject late snapshots and keep the 420-second outer deadline, prompt handling, real consent taps, navigation and entitlement assertions.

The new XCTest uses the observed timing and covers a warm launch, disappearing controls, later transitions and the outer cap. The updated host guard in `scripts/test-ios-simulator-smoke.py` failed against the old source. All 68 smoke tooling tests and 25 toolchain, diagnostic, web provenance and native evidence checks then passed on Linux. Hosted XCTest on both families and PR checks remain pending.

Only disposable simulator testing changes. No application, signing, data, access or deployment changes. A genuinely blank startup can now take 75 seconds longer to fail. Revert the Swift and Python changes together to restore the old limit. Separate work in #493, #504 and #508 stays on its own branches. Reconcile first-run tests with #508 when integrating its new guide.
