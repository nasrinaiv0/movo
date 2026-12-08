# 2026-12-08 — iOS smoke: post-boot settle before launching MOVO

## Purpose
`build-ios` failed in about a third of recent runs at `xcrun simctl launch … com.nasrinai.movo`, with a 180 s timeout before any MOVO code or test ran. That cost re-runs on every PR and a fresh round of `docs/PR_PROGRESS.md` conflicts for the PRs still waiting.

## Evidence (52 hosted `build-ios` jobs, 117 launches, macos-26 image 20261111.635, Xcode 26.6)
| Outcome | Launches | Gap from `bootstatus -b` returning to `launch` (median) |
|---|---|---|
| Fast (under 60 s) | 72 | 63 s |
| Slow but succeeded (60–177 s) | 18 | 20 s (none later than 39 s) |
| Timed out (180 s) | 27 | 22 s (26 of 27 at 42 s or less) |

- Successful launch times stretched to 177 s, so the 180 s limit was cutting off slow launches.
- The cold-restart retry launched about 15 s after its own `bootstatus`. Every iPhone failure we checked timed out again on that retry.
- The runner image and Xcode were the same across passes and failures, so they don't explain it.

## Change
- `scripts/ios-simulator-smoke.py`:
  - New `POST_BOOT_SETTLE_SECONDS = 60` and `settle_after_boot()`. Each launch waits until 60 s have passed since `bootstatus` returned; the install already counts toward that time.
  - The cold-restart relaunch waits the full settle time instead of 15 s.
  - The screenshot and deep-link cold-recovery paths record the boot time and settle the same way.
- Unchanged:
  - The 180 s launch timeout and the one cold-restart retry.
  - A nonzero launch exit is never retried.
  - A second timeout fails CI.
  - The deep link and the screenshot remain mandatory.
- `scripts/test-ios-simulator-smoke.py`:
  - The retry test now expects the settle wait.
  - New tests cover the remaining-time calculation, no wait once settled, timeouts that never change, and the settle before the relaunch on the deep-link recovery path.

## Cost
At most 60 s minus the install time per device (the install usually takes 20–80 s), so roughly 0–40 s per device. The retry path waits 45 s longer than before. Passing jobs take 32–56 min of the 60 min limit, so `timeout-minutes` is unchanged.

## Tests
`python3 -m unittest discover -s scripts -p 'test_*.py'`: all 39 pass on Linux with fake runners. The native behaviour can only be checked on the hosted macOS runner.

## Data, security and rollback
- Data/security: none. CI harness only; no app code, data, secrets or permissions.
- Rollback: revert the commit.

## Remaining release gates
- `build-ios` on this PR's head.
- This is a measured improvement, not proof. One green run is one sample against roughly a 1-in-4 launch timeout rate, so judge it over the next runs on `main` and PRs. If timeouts continue with gaps of 60 s or more, the next step is a readiness probe (a bounded launch of a built-in app) or booting the simulator during the build.
