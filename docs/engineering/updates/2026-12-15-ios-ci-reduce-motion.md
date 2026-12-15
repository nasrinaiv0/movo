# 2026-12-15 — iOS CI: simulators run with Reduce Motion

## Problem

- **Symptom.** `MOVO iOS build` failed on the iPad on every run since 02:14Z on 15 Dec, including branches that never touched the bottom bar. The iPhone failed on some runs too.
- **Failing points varied:**
  - "Failed to get matching snapshot: Timed out";
  - `simctl launch` timeouts;
  - "Guest navigation did not become ready";
  - "Appearance action missing".
- **Main 46097e54, re-run once.** It failed again with "Guest navigation did not become ready" after 589 s. At that moment the accessibility dump showed MOVO on Home, with `movo.chrome.tab.Menu` existing, enabled and hittable. Element lookups took about 31 s each, so the test's 420 s admission budget ran out.
- **Production config.** `seasonal_theme` has had the Christmas theme and `snow: true` since 12 Dec. Every page then runs continuous animations: 37 snowflakes with two animations each, plus the 2.5D holiday layers. That keeps the WKWebView busy, which plausibly explains why accessibility snapshots on hosted iPad simulators are so slow.
- **Not verified on a Mac.** The hosted runs will confirm or refute this.

## Change

- **`scripts/ios-simulator-smoke.py`.**
  - New `enable_reduce_motion(device_id)` runs `xcrun simctl spawn <udid> defaults write com.apple.Accessibility ReduceMotionEnabled -bool true`.
  - `smoke()` calls it after `bootstatus` and before install and launch.
  - The setting is stored on the device, so the XCTest step that follows on the same simulator inherits it, including after a recovery restart.
- **Why this is enough.** MOVO already turns its motion off under Reduce Motion: `canAnimate()` follows `prefers-reduced-motion` and the `ios-reduce-motion` class, and the snow is not drawn at all. The acceptance test still exercises the same first-run screens, navigation, Settings and Appearance.
- **Coverage.** Animated rendering stays covered by the web and Playwright tests.
- **`scripts/test-ios-simulator-smoke.py`.** Two tests cover the exact command, the selected UDID, and the order (after boot, before install).

## Data and security

- None. This changes CI simulator settings only. No app code, data, storage, network or permission change.

## Validation

- `scripts/test-ios-simulator-smoke.py`: 58 tests pass.
- `test-ios-toolchain.py`, `test_ios_failure_diagnostics.py`, `test_verify_ios_web_bundle.py`, `test_native_evidence.py` and `test_integrated_harness.py` pass.
- The hosted iOS build on this PR is the real check.

## Rollback

- Revert the commit.

## Remaining gates

- The hosted `MOVO iOS build` must pass for both iPhone and iPad on this PR.
- If the iPad still times out with motion off, the snow hypothesis is wrong, and the next step is the simulator diagnostics artifact.
