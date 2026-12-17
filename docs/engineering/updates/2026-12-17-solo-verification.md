# Solo web verification · 2026-12-17

Codex · branch `fix/solo-verification` from `a6fe6f241f890bfb98a8a7c05f9d20201457e69a`. Owner requested removal of routine GitHub approvals for solo development.

## Findings and changes

- [The original run](https://github.com/nasrinaiv0/movo/actions/runs/50046933428/job/154283269571) got past review and all four exact-main CI checks. Fetch failed while verifying the preview. No staged or final check ran. The runner had an empty preview automation credential. Unauthenticated GET requests to the release manifest on both immutable hosts returned 302, while the public host returned 200. The original generic error did not identify the exact request.
- `scripts/check-movo-release-ci.cjs` previously rejected zero PR approvals and environments without reviewers. Web verification now accepts a protected PR branch with zero required approvals and a reviewer-free environment with a branch policy. It still requires exactly main, no tags or admin bypass, strict GitHub Actions checks and all four exact-main workflows. Configured reviewers must still be independent. Apple release checks retain both review requirements.
- `scripts/movo-release-evidence.cjs` reports missing preview or staged automation access on manifest redirects and 401/403 responses without following redirects, logging credentials or printing the redirect location. Hashes, deployment identity, missing-file and rollback checks remain mandatory.
- Tests in `scripts/check-movo-release-ci.test.cjs` and `scripts/movo-release-evidence.test.cjs` cover solo and malformed policies, Apple isolation and both protected hosts. Updated `docs/engineering/movo-release-gates.md` and `docs/PR_PROGRESS.md`.

## Verification and handoff

Node 26.14.0 · `node --test scripts/check-movo-release-ci.test.cjs scripts/movo-release-evidence.test.cjs` · baseline 27 passed after restoring sparse fixtures and allowing loopback. Both new cases failed before implementation. Final run 29 passed, zero failures or skips, exit 0. `git diff --check` passed. No product UI, customer data, database, signing or production changes. Hosted PR tests and live verification remain separate.

The GitHub account available to the CLI lacks admin rights. In ruleset 29151264 retain PRs and all three strict checks while setting approvals to zero. Merge the tested change before disabling required reviewers for `movo-release-verification`. Retain the existing main-only branch restriction and no admin bypass. Review write access because trusted writers can merge workflow changes after CI without a second reviewer. Configure the environment secrets `MOVO_VERCEL_PREVIEW_BYPASS` and `MOVO_VERCEL_STAGED_BYPASS` for the protected hosts through secure settings. The skipped staged step gives no evidence of its secret status. Never put values into chat, code or logs.

Run fresh verification on the new main SHA with its own immutable preview and staged IDs. Keep production promotion separate. Roll back by restoring one PR approval and an independent environment reviewer with self-review blocked, then reverting this PR through normal checks.
