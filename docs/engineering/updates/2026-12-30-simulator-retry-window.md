# Keep early mobile build requests open during a simulator retry

30 December 2026 · Codex · [Source branch](https://github.com/nasrinaiv0/movo/tree/fix/mobile-simulator-retry-window-20261230) · Based on [#548](https://github.com/nasrinaiv0/movo/pull/548).

## Reproduction

On [1e65a91](https://github.com/nasrinaiv0/movo/commit/1e65a91ee2e15afdb32350d3223fe0a99ae6d04d), both releases had been waiting on Linux for [iOS](https://github.com/nasrinaiv0/movo/actions/runs/52758183564). GitHub could not assign the [iPhone job](https://github.com/nasrinaiv0/movo/actions/runs/52758183564/job/163291881055) to a hosted Mac. Its runner ID was zero and it ran no steps. The iPad passed, then the combined check correctly failed. The [production IPA request](https://github.com/nasrinaiv0/movo/actions/runs/52758557050/job/163293145931) read this result at 13:55:36 UTC and the [AAB v232 request](https://github.com/nasrinaiv0/movo/actions/runs/52758647958/job/163293450256) at 13:55:55. The [iPhone retry](https://github.com/nasrinaiv0/movo/actions/runs/52758183564/job/163313271029) was created at 13:55:58. Both requests exited before signing, leaving no artifact or upload.

## Change

- In `scripts/check-movo-release-ci.cjs`, an initial store request that already observed a pending simulator push can keep waiting through a short interval before an operator starts a retry of that same run. Require both device records for the requested commit, the failed aggregate step and at least one cancelled device with no runner and zero steps. Every other device must have passed its launch and XCTest steps. A warning links to each unassigned job.
- Limit the gap to three two-minute polls total inside the original 150-minute wait. Recheck branch, protections, release environment, merged PR and all workflows at every poll. An existing failure on first inspection, an assigned cancellation, a new failing run, missing records or a test failure still stops the build. Signing and delivery rechecks remain immediate. No new permissions, writes to GitHub Actions, automatic reruns, queue changes or extra signing attempts.
- `README.md` and `docs/store-compliance/OWNER_RELEASE.md` distinguish an active request from a stopped one. Retry only the unassigned simulator while the release is waiting. Start fresh release requests if they already stopped before signing.

## Verification

All 41 existing tests in `scripts/check-movo-release-ci.test.cjs` passed unchanged. Five added cases failed before the implementation. All 57 passed after the fix, including both store commands, recovery limits, mixed failures, changed main and incomplete results. The wider local run passed 227 Node and 76 Python tests with three additional Mac-only cases skipped. Actionlint passed on the AAB, seasonal, Android test and Apple listing workflows. A local replay of the first two failed simulator attempts and the third queued attempt used the actual job names, steps and conclusions from GitHub. Both store checks waited through the recovery intervals and still blocked signing on the pending result.

## Risk and recovery

No app code, user data, database, store declarations, distribution selection or signing identities change. This cannot supply a hosted Mac. If capacity remains unavailable, the request still fails closed. Inspect the actual runner assignment and failed steps before another attempt. Revert this change through normal review to restore immediate failure between attempts. Verify the exact PR checks and main workflows before future releases. App Review and Google Play submission remain separate.
