# Restore the post-merge release audit

30 December 2026 · Codex · [fix/mobile-release-audit-20261230](https://github.com/nasrinaiv0/movo/tree/fix/mobile-release-audit-20261230) · [#545](https://github.com/nasrinaiv0/movo/pull/545) follow-up

## Evidence

The [PR audit](https://github.com/nasrinaiv0/movo/actions/runs/52663074657/artifacts/18204826106) on 54ef4b9 returned zero findings. The [main audit](https://github.com/nasrinaiv0/movo/actions/runs/52672387552/artifacts/18207328449) on 2217882 returned four affected development entries. Both revisions have the same Git tree. The two underlying advisories are [tar](https://github.com/advisories/GHSA-q375-c72j-q2hj) and [minimatch](https://github.com/advisories/GHSA-p9q2-3w37-w9wr). Their dependents are Capacitor CLI and Glob. The production audit was clean. Locally reproduced the release block with the existing zero-advisory check.

## Change and validation

Update the two existing overrides in package.json to tar 8.2.3 and minimatch 11.0.31. Verified both integrity strings against npm. Regenerated package-lock.json with npm 11.19.1. Four development entries changed, including the required nonrecursive-glob-match and brace-expansion patches. No production dependency, application code, signing policy, workflow, endpoint or data change.

Clean install, full and production audits, all 19 dependency tests and notice generation passed. Checked 83 recent GitHub-reviewed npm advisory entries against the updated lockfile with no match. Extracted all five Capacitor CLI templates through the installed CLI and compared each file tree with system tar. All matched. Generated third-party notices were byte-identical.

## Release and recovery

Require fresh PR and main results, including both native Apple simulators and the Android build. Verify the deployed main commit. Only then use the protected App Store description operation, App Store Connect delivery and signed AAB download. These tests grant no public distribution clearance. If an incompatibility appears, hold signing and review an alternative patched release. Reverting both package files alone reintroduces the failed audit.
