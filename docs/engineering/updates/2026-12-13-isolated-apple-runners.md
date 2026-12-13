# Require independent iPhone and iPad simulator runs

2026-12-13 · Codex · [#424](https://github.com/nasrinaiv0/movo/pull/424) · parent `a2dfb9b4` · CI-02 (P0) · TESTED locally, hosted acceptance pending.

## Failure and scope

The [second run](https://github.com/nasrinaiv0/movo/actions/runs/49041008523/job/150858720002) passed iPhone launch, XCTest and confirmed shutdown. iPad launch recovery then timed out in CoreSimulator shutdown at 90 s. Diagnostics artifact 16648371357 recorded timeouts on the device list (20 s), host process list (10 s) and unified logs (45 s). There were 87 GiB available on the host data volume. The job hit its one-hour limit. This confirms a stalled host during the second device. It does not establish what initially stalled the simulator or that MOVO passed iPad tests.

The serial job spent much of its one-hour budget on the first device. The same pattern affected [#421](https://github.com/nasrinaiv0/movo/actions/runs/49058548962/job/150904424037), [#422](https://github.com/nasrinaiv0/movo/actions/runs/49010617616/job/150845149484) and [#423](https://github.com/nasrinaiv0/movo/actions/runs/49040360343/job/150845055624). All three passed iPhone XCTest. #422 failed iPad launch. #421 and #423 reached iPad XCTest but were cancelled. [#425](https://github.com/nasrinaiv0/movo/pull/425) was still running the original iOS job when checked.

## Implementation

- `.github/workflows/ios-build.yml` gives each device family a fresh macOS 26 runner. Both use the same source, build policy, provenance checks, smoke script, 60-minute job limit and XCTest assertions. The Watch and physical-target Release builds run once on the phone runner. An explicitly requested Duo remains mandatory on the tablet runner. Each device requires its own launch, test and artifact steps. Diagnostic names include device family to avoid upload collisions. No new retry or bypass.
- A permissionless aggregate keeps the existing `build-ios` status and fails if the matrix does not succeed. `scripts/check-movo-release-ci.cjs` now requires that aggregate plus each exact-source launch and XCTest. A successful summary with skipped device steps cannot authorize a release.
- `scripts/check-movo-release-ci.test.cjs` exercises the changed workflow, executes the device gate with failure, cancellation, missing, skipped and passing outcomes, and rejects stale or missing device evidence.

## Validation and rollback

The original implementation failed 4 of the 10 revised checks. The first combined run needed public assets and the Xcode project restored in the local sparse checkout. After including those paths, `node --test scripts/check-movo-release-ci.test.cjs scripts/movo-release-evidence.test.cjs scripts/check-ios-release-readiness.test.cjs scripts/check-app-store-rights.test.cjs` passed 29/29 under Node 26.14.0. `node scripts/check-ios-release-readiness.cjs`, `python3 scripts/test-ios-simulator-smoke.py` (43), `python3 scripts/test-ios-toolchain.py` (4), `python3 -m unittest discover -s scripts -p 'test_*.py'` (39) and `git diff --check` all exited 0. Actionlint 1.7.7 initially rejected the existing macos-26 runner name. Declaring this one label in a local lint configuration passed without other exceptions.

CI and release evidence only. No product visuals, data, auth, billing, API, secrets or database changes. The split adds a second macOS runner and recompiles simulator assets on each host. Review the hosted jobs for both families, including screenshots. Signed device acceptance and independent review still apply. Revert this commit as a unit to restore both the serial workflow and its matching verifier.
