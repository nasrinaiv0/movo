# Clear the prior smoke prompt before the first WebView query

**CI-03 · P0 · IN PROGRESS.** [#424](https://github.com/nasrinaiv0/movo/pull/424), parent `6d58a5b08cd88db98e5a5aaf67d23ab6e072f51f`. No product code, authentication, entitlement, database, store or release permission changes.

### Evidence and correction

The [fresh iPad job](https://github.com/nasrinaiv0/movo/actions/runs/49076471912/job/150961548161) installed and launched MOVO and captured a PNG. XCTest reached foreground at 27.35 seconds. Its first WebView snapshot timed out with “Timed out while evaluating UI query” at the old `ios/App/UITests/MOVOAcceptance.swift:89` and failed with exit 65. The [original screenshot](evidence/2026-12-13-simulator/ipad-url-prompt.png) and the XCTest recording from artifact 16660623747 show an **Open in MOVO?** SpringBoard confirmation over startup. The query attachment targets the WebView. A launcher screenshot of that prompt alone cannot verify the app. The old code could only dismiss it after a successful WebView query. This is a confirmed test-order defect. Another host or application delay remains possible.

`ios/App/UITests/MOVOAcceptance.swift:89–110` now checks for the MOVO open-URL confirmation before relaunch, captures and cancels it when present, and requires dismissal. The existing first-run loop still handles a late prompt. The later deliberate URL accepts only a matching MOVO prompt and still requires a real plan sheet, Platinum lock and absent posting action. No dismissal of consent, injection of user state, longer WebView timeout, assertion retry or skipped check. `scripts/test-ios-simulator-smoke.py` guards the ordering and security assertions.

### Checks and next steps

The new regression failed on the previous Swift source. With the change, `python3 scripts/test-ios-simulator-smoke.py` passed 44 tests, `python3 scripts/test-ios-toolchain.py` passed 4, and `python3 -m unittest discover -s scripts -p 'test_*.py'` passed 39. A sparse checkout first lacked js-yaml. With NODE_PATH pointing at the clean Node 26.14.0 dependency tree, `node --test scripts/check-movo-release-ci.test.cjs scripts/movo-release-evidence.test.cjs scripts/check-ios-release-readiness.test.cjs scripts/check-app-store-rights.test.cjs` passed 29 tests. `node scripts/check-ios-release-readiness.cjs` and `git diff --check` exited 0.

Xcode and CoreSimulator are unavailable on the Linux host. Require both fresh iPhone and iPad XCTest results and their evidence on this revision, plus the aggregate. No production deployment. Revert this test-only commit to restore previous ordering if the preflight is incompatible and keep release blocked while investigating.
