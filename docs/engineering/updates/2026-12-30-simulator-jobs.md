# Reduce Safari launches and release superseded Mac jobs

30 December 2026 · Codex · [#545](https://github.com/nasrinaiv0/movo/pull/545)

## Evidence

The owner saw three pending jobs on bac5e54. The [base capture](https://github.com/nasrinaiv0/movo/actions/runs/52632787747/job/162875599985) reached its 75-minute capture limit with the head queued behind it. The cleanup step then started. The script called `simctl openurl` for every shot, including a 70-pixel scroll. Previous [timing evidence](2026-12-21-pr512-feedback.md) shows a single URL launch can take minutes.

The [iPhone job](https://github.com/nasrinaiv0/movo/actions/runs/52632787691/job/162891720443) passed all ten tests on stable Xcode 27.3. The [iPad job](https://github.com/nasrinaiv0/movo/actions/runs/52632787691/job/162906148578) waited 15 minutes and finished with runner ID zero and no steps. GitHub reported that no hosted runner acquired the job. The aggregate correctly failed. A previous [superseded run](https://github.com/nasrinaiv0/movo/actions/runs/52632167997) kept the native queue occupied after ordinary cancellation until the remaining unassigned job was cancelled. All twelve Linux workflows passed, including [Android test signing](https://github.com/nasrinaiv0/movo/actions/runs/52632787726) and [purchase integrity](https://github.com/nasrinaiv0/movo/actions/runs/52632787743).

## Changes

Use independent Safari matrix jobs. Within each disposable build copy, publish the next position through an atomic file replacement on the loopback server. The visible tab scrolls in place and navigates once for the theme change. The host waits for the requested view before taking each real simulator screenshot. A stalled call still gets one restart and a new tab. The same evidence, cleanup and timeout checks apply. No QA script is added to a product build.

Only pull request runs cancel superseded simulator work for their ref. The device jobs still accept an intentionally skipped branding step and require successful preparation when requested. They now respect cancellation. Keep the independent iPhone and iPad Macs, aggregate check, Xcode 27.3, release queue, manual runs, main and protected credentials unchanged. A busy hosted pool can still reject a request. Check the runner ID and steps before retrying an unassigned job.

## Tests and recovery

The new workflow tests failed before the fixes. A local WebKit harness using a simulated device bridge reproduced six URL launches. With the fix, it captured light and dark Home at 0, 260 and 330 CSS pixels through one tab per build. Inspected the twelve images using the same local production bundle in both routing slots. The GitHub jobs must verify the actual base and head separately. A simulated screenshot failure at 260 pixels recovered once and all six shots completed. Simulating a second failure stopped the test after one restart.

Passed 133 Node tests, 146 Python tests with three additional macOS-only skips, 19 wearable checks, Bash syntax and the GitHub parser for five workflows. Revert this follow-up through review to restore sequential browser jobs, individual URL launches and the former native cancellation policy. No release state or user data needs restoration.

## Separate Safari from ARM capacity

30 December 2026 · Codex · [#545](https://github.com/nasrinaiv0/movo/pull/545). On 6555cc1, [iPhone, iPad and the aggregate](https://github.com/nasrinaiv0/movo/actions/runs/52645259715) passed with 19 applicable XCTest cases and one phone-only skip on iPad. Inspected the simulator images, verified the exported unsigned checksums, SDK 27.3 and minimum iOS 15. [Test AAB 138](https://github.com/nasrinaiv0/movo/actions/runs/52645259359) checked 1,854 assets. The [updated Safari capture](https://github.com/nasrinaiv0/movo/actions/runs/52645259399/job/162927427678) saved all six images in under 22 minutes. The base simulator stalled while taking the third screenshot, then failed to reopen Safari with POSIX error 60. Checked the partial archive. Three attempts reported insufficient hosted macOS ARM capacity and ran no base steps. The [following attempt](https://github.com/nasrinaiv0/movo/actions/runs/52645259399/job/162955936721) failed during capture, skipped the upload and remained in runner cleanup for over 20 minutes without logs.

GitHub lists a [standard Intel Mac with 14 GB of RAM](https://github.com/github/docs/blob/main/data/reusables/actions/supported-github-runners.md) and the [same iPhone 17 Pro and iOS 26.5 runtime](https://github.com/actions/runner-images/blob/main/images/macos/macos-26-Readme.md). Select that pool for both browser builds only. The 7 GB ARM runners remain available to native Xcode 27.3 jobs. No larger runner, new permission, alternate device test or change to application code. Runner availability remains outside the workflow's control.

Both runner assertions failed before the change and passed afterward. Passed 133 Node tests, 146 Python tests with three Mac-only skips, 19 wearable checks, five workflow parses and Bash syntax. Verify all jobs again, including real simulator images and cleanup. Revert this runner change through review to return browser captures to the standard ARM pool.
