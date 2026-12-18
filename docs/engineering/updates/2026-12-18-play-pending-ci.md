# Dispatch during main CI · 2026-12-18

Codex · fix/play-pending-ci from 9c64669b830490fe12b181f068fe707025890fc4

[Run 216](https://github.com/nasrinaiv0/movo/actions/runs/50217237298) rejected an unrestricted environment. Verified only branch main and no admin bypass after owner configuration. [Run 217](https://github.com/nasrinaiv0/movo/actions/runs/50217730293) passed that gate but treated running iOS CI as terminal. [Main iPhone](https://github.com/nasrinaiv0/movo/actions/runs/50216388905) subsequently failed the launch step. Waiting cannot make a failed run eligible.

.github/workflows/google-play-release.yml opts into 25 one-minute retries only before compliance, with a 28 minute step cap and corresponding job budget. scripts/check-movo-release-ci.cjs checks current main, protections, merged PR and all required runs on every pass. Failed or missing checks stop immediately. Final signing check stays immediate. No UI, data or credentials changed.

scripts/check-movo-release-ci.test.cjs reproduced three failures before implementation. Node 26 with existing js-yaml, node --test scripts/check-movo-release-ci.test.cjs scripts/check-store-compliance.test.cjs scripts/app-icons/play-version-preflight.test.cjs passed 33/33 after sandbox EPERM on child processes was resolved. python3 scripts/test_android_bundle.py passed 3/3. actionlint .github/workflows/google-play-release.yml and git diff --check passed.

The google upload preflight still reports missing candidate and 11 review sections in docs/store-compliance/evidence.json. Obtain signed evidence for the final source and green main checks before dispatch. No production signing, publication or database change. Revert this PR to restore immediate preflight failure. Follow PR for exact-head results.
