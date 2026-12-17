# Solo store release checks · December 17, 2026

Codex · [PR #481](https://github.com/nasrinaiv0/movo/pull/481) · `fix/store-compliance-preflight` following b348710a. [PR #482](https://github.com/nasrinaiv0/movo/pull/482) remains separate and combines with these changes in a local merge check.

## Problem and change

The owner requested removal of repeated review prompts after review. The Apple verifier rejected a protected main branch with zero approving reviews and separately required a GitHub environment reviewer. Google Play already supported solo dispatch. This update supersedes the Apple-specific minimum GitHub approval count in the earlier December 17 handoff.

- `scripts/check-movo-release-ci.cjs` accepts a zero minimum for both stores. It still verifies a merged PR at the current main SHA, branch policy, disabled administrator bypass, strict GitHub Actions checks and four successful workflows. Configured reviewers must prevent self-review.
- `scripts/apple-release/preflight.cjs` uses the common merged-PR check once per verification. `.github/workflows/apple-app-store-release.yml` names the automated checks accurately. No change to trigger, credentials, attestation, rights, actual native acceptance or signing behavior.
- `scripts/check-movo-release-ci.test.cjs` covers solo Apple dispatch, wrong branch type, no deployment protection, permissive reviewer settings, bypass and missing PR. `docs/app-store/GITHUB_IPA_RELEASE.md`, `docs/store-compliance/README.md`, this record and `docs/PR_PROGRESS.md` document the setup.

## Validation

Node 26.14.0. The new case first failed with “Main lacks the required pull request policy” (17 passed, one failed, exit 1). After the change `node scripts/check-movo-release-ci.test.cjs` passed 18/18. In an isolated checkout with the code changes, the following commands exited 0. The release suite passed 129 tests, zero skipped, and the Apple Python suite passed 14 tests. No UI changed.

```bash
npm ci --offline --no-audit --no-fund
node --test --test-reporter=tap scripts/check-ios-release-readiness.test.cjs scripts/check-store-compliance.test.cjs scripts/check-movo-release-ci.test.cjs scripts/apple-release/*.test.cjs scripts/app-icons/{play-version,play-version-workflow,branding-dispatch,android-launcher,android-badge-icons,ios-shadow}.test.cjs scripts/check-app-store-rights.test.cjs scripts/validate-android-auth-config.test.cjs scripts/movo-release-evidence.test.cjs scripts/moderation.test.cjs scripts/serve-movo.test.cjs
python3 scripts/apple-release/test_release.py
```

## Remaining work and rollback

At inspection the repository required a PR with zero approvals and strict checks. Both store environments existed, with no selected deployment branches and admin bypass enabled. The connected GitHub role lacked administration and secret inventory returned HTTP 403. Administrators must select only branch main and disable bypass in both environments. Verify signing setup privately. No production, store, signing or database action was taken.

Both reviewed evidence registers still contain pending entries. Restore the redacted approved materials and detached signature matched to the final candidate. Never fabricate or reuse a signature across changed content. Verify the shipped support page (production still returned 404), hosted moderation, signed devices and purchase lifecycle. Both PRs had a hosted macOS job canceled under capacity constraints. #482's iPad passed and its iPhone retry was queued. Check the latest runs on each PR before release. Revert this commit to reinstate the earlier GitHub approval policy.
