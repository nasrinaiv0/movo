# Claude Code reference for internal TestFlight

26 December 2026 · Codex · `docs/claude-testflight-recovery-20261226` · base `d7ef2d4a`

The owner asked how Claude can diagnose and recover a missing internal upload. The old troubleshooting note treated a job with no steps as evidence that signing had never started. In [run 33](https://github.com/nasrinaiv0/movo/actions/runs/51898142838), build 1.0.32 was already signed. The [delivery check](https://github.com/nasrinaiv0/movo/actions/runs/51898142838/job/160460958871) reported that GitHub could not assign a hosted runner.

[Run 34](https://github.com/nasrinaiv0/movo/actions/runs/51904235539) had already delivered build 1.0.33 from the same commit before this documentation task began. Its [delivery job](https://github.com/nasrinaiv0/movo/actions/runs/51904235539/job/160477428085) used the new run’s own artifact. Apple accepted it. Processing and tester access remain separate checks. Neither run authorizes a future upload.

## Changes and verification

- Added the manually invoked [Claude Code skill](../../../.claude/skills/movo-testflight/SKILL.md). Linked it from `CLAUDE.md`, `README.md` and the [Apple guide](../../app-store/GITHUB_IPA_RELEASE.md#troubleshooting-and-rollback). No executable hooks, extra permissions, release code or settings changed.
- The first simulated response missed the check annotation query and proposed `gh run view --json headSha,attempt,event,jobs,url`. GitHub CLI 2.46 lacks that `attempt` field. The guide now uses REST. Further simulations covered runner assignment, an accepted replacement, uncertain upload, changed main, missing authorization and a blank dispatch response. These were instruction tests, without a Claude Code runtime.
- Read-only GitHub queries reproduced both job histories, the runner annotation and the matching artifact ID, ZIP digest, IPA hash and Apple acceptance for run 34. Offline checks parsed the frontmatter, checked links and shell syntax, and exercised both signed targets with widgets on and off through a mock CLI. Missing selections stopped before dispatch. All 96 local Node release, readiness, CI and compliance checks passed using synthetic fixtures.

## Update after #529 and #530

[#529](https://github.com/nasrinaiv0/movo/pull/529) replaced the upload checkbox with a `distribution` choice, renamed the delivery job and changed its success message. The first version of this guide would have dispatched an input that no longer exists and looked for a job that no longer has that name. Claude merged main, kept both sides of the two conflicting documents and updated the guide:

- The authorized dispatch selects **TestFlight Internal Build**. The guide rules out **App Store Production Build**, which has separate public records and its own owner decision.
- Job names and log messages match the current workflow. The names used by build 1.0.33 and earlier are noted for older runs.
- Added the case where Apple accepts a production build and the later eligibility step fails, for example while the encryption question is open. That needs no second upload.

The dispatch inputs, job name, choices and log messages were compared with the workflow and scripts on main. No Apple workflow was dispatched.

## Boundaries and rollback

No Apple workflow was dispatched for this change. No signing credentials, personal records or raw logs were saved. Keep the existing owner, CI, privacy, export and internal-only gates. Revert this documentation commit to remove the command and restore its entry points. Review the PR checks before merging.
