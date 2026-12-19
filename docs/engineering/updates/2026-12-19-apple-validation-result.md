# Apple IPA validation result · 2026-12-19

Codex investigated [the combined release](https://github.com/nasrinaiv0/movo/actions/runs/50537085035/job/155936319143) on b613c03. Local verification completed before the release script reported an ambiguous failure. The retained logs contain neither the altool exit status nor an Apple code. They cannot establish whether Apple rejected the IPA.

In scripts/apple-release/connect.cjs, request JSON for validation before download and again before approved delivery. Require zero exit, a nonempty success-message and no reported errors. Keep upload behavior, signing, artifact gating and approvals intact. Limit diagnostics to fixed categories, numeric status and bounded Apple codes. Raw responses may contain private account data. No schema or app data changes. See docs/app-store/GITHUB_IPA_RELEASE.md for troubleshooting.

Updated automatic.test.cjs and release.test.cjs under scripts/apple-release. Synthetic cases cover clean confirmation, conflicting output, malformed results, timeouts, cleanup, redaction and blocked upload. On Linux, all 86 tests in the workflow Node release command passed using Node 26.15.1. Python test_release.py passed 29 with two macOS-only skips. No UI changes.

Require fresh CI and review. After merge and separate owner authorization, verify the combined IPA using a new main workflow with delivery off. An actual Apple rejection still needs correction based on its reported reason. No production build, credential use or upload in this change. Roll back through a reviewed revert, retaining the validation gate.
