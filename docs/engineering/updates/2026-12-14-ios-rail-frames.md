# Measure iPad navigation frames once per layout

Codex · December 14, 2026

## IOS-14 · IN PROGRESS · No deployment

The [iPad job for 731b4dc9](https://github.com/nasrinaiv0/movo/actions/runs/49142297769/job/151169806362) advanced past agreement, opened Menu and reached the expanded navigation assertions. Its iPhone companion passed. At 415.80 seconds, the runner asked for the Home frame again. Retries at 446.97 and 478.18 were followed by a matching-snapshot timeout at `ios/App/UITests/MOVOAcceptance.swift:224`. There was no reported overlap. A live `XCUIElement.frame` was read on both sides of every pairwise comparison. Repeated accessibility queries were expensive even after the control had already been measured.

### Change

`ios/App/UITests/MOVOAcceptance.swift:204` reads app, WebView, menu content, settings and each hittable tab frame once per expanded-screen measurement. All unordered pairs are still compared. Width, position, gutters, count, settings and planning clearance, Duo bounds and the 44-point minimum remain asserted. With five buttons, the ten overlap comparisons now use the captured rectangles instead of twenty additional live frame lookups. No timeout extension, skipped step, storage injection, production app change, database action or new permission.

`scripts/test-ios-simulator-smoke.py` guards the frame collection, minimum sizes and pair checks. It failed against the repeated queries before the implementation. This source check is supplementary to the real simulator tests.

### Verification

On Node 26.14.0 in an isolated checkout of 731b4dc9 with the changes applied, each command exited 0.

- `python3 scripts/test-ios-simulator-smoke.py` (53 tests)
- `python3 scripts/test-ios-toolchain.py` (5)
- `python3 -m unittest discover -s scripts -p 'test_*.py'` (39)
- `node --test scripts/check-ios-release-readiness.test.cjs scripts/check-movo-release-ci.test.cjs scripts/movo-release-evidence.test.cjs` (27)
- `node scripts/check-ios-release-readiness.cjs` and `git diff --check`

The change is test-only. No customer screenshot change. Require both macOS simulator jobs on the latest PR commit and again on the release SHA. No signed TestFlight acceptance is implied. The separate [#428](https://github.com/nasrinaiv0/movo/pull/428) covers overlapping first-run behavior. Review the alternatives together and avoid landing competing changes to the same flow. Revert this commit through a reviewed PR if the measurements prove unreliable.
