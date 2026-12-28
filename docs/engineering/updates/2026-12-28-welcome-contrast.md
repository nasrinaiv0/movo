# Check both welcome titles on the saved frame

28 December 2026 · Codex · fix/welcome-frame-check · base 0444327

[PR #534 iPhone](https://github.com/nasrinaiv0/movo/actions/runs/52351083219/job/161918623822) reported no dark pixels in Sign up and passed on the same source on retry. The same assertion affected iPad in #533. The old check waited for stable Sign in geometry, then sampled each element separately and saved a third screenshot. That evidence cannot establish what was visible in the failing crop.

Rendered Walkthrough with its production CSS and fictional callbacks in local Chromium. Paused intro-arrive on intro-options at 105 and 400 ms. The 128 × 24 center samples went from zero dark pixels to 2,607 at 390 px and 2,519 at 820 px. Inspected the gray and black frames. This reproduces a possible failure during the fade. Timing on the failed simulator remains unknown.

In ios/App/UITests/MOVOAcceptance.swift require both visible button crops in the same saved screen frame, within the original ten seconds and overall guest deadline. The central crop and strict pixel thresholds remain unchanged. A timeout retains the observed frame and logs both rectangles and results. No credentials, real accounts, app UI or runtime behavior changed.

The scripts/test-ios-simulator-smoke.py regression failed before the change and all 88 host tests passed afterward. Added XCTest threshold coverage. Hosted iPhone and iPad verification pending. Revert this PR to restore separate element screenshots. #537 is unrelated.

## Integration on 28 December

Codex merged main 784eee3 after billing PR #540 landed. No simulator code changed in this synchronization. The earlier iPad job was cancelled before assignment, so it provides no iPad evidence. All 88 simulator harness tests passed on the integrated tree. Native GitHub checks run independently on the new revision. The existing rollback and release boundaries still apply.
