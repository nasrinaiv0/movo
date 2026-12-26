# GitHub Actions used by MOVO release checks

26 December 2026 · Codex · `security/pin-movo-ci-actions-20261226` · [Base after #529](https://github.com/nasrinaiv0/movo/commit/25d6ef246bc1f224d782a415770a25751d8ab1e5)

## Scope

The [distribution audit](2026-12-26-apple-distribution.md) found that the two protected signing workflows already pin external actions. Some of the required checks still ran mutable v4 tags. A tag can move between a PR check and the run on main. Three checkouts also left read credentials available to later build steps. The audit covered configuration and build results. It did not inspect historical access logs.

The follow-up is separate from [#529](https://github.com/nasrinaiv0/movo/pull/529). It does not change the protected Apple and Google workflows, signing or upload settings, available targets, runner versions, store declarations, permissions on production environments, secrets, databases or subscription logic.

## Changes

Across nine workflow files, replaced 22 v4 references with the exact commits already resolved by GitHub. The references were checked against the upstream actions and [the iPhone run](https://github.com/nasrinaiv0/movo/actions/runs/51957749155/job/160643846558), [the Android run](https://github.com/nasrinaiv0/movo/actions/runs/51955534301/job/160636898481) and [the purchase security run](https://github.com/nasrinaiv0/movo/actions/runs/51961555816). No action version upgrade is included.

| Action | References fixed | Verified revision |
| --- | ---: | --- |
| Checkout | 6 | [11d5960](https://github.com/actions/checkout/commit/11d5960a326750d5838078e36cf38b85af677262) |
| Set up Node | 6 | [49933ea](https://github.com/actions/setup-node/commit/49933ea5288caeca8642d1e84afbd3f7d6820020) |
| Set up Java | 2 | [cf277c6](https://github.com/actions/setup-java/commit/cf277c60eb25467037889841efdb72551f06f6c3) |
| Download artifact | 1 | [d3f86a1](https://github.com/actions/download-artifact/commit/d3f86a106a0bac45b974a628896c90dbdf5c8093) |
| Upload artifact | 7 | [ea165f8](https://github.com/actions/upload-artifact/commit/ea165f8d65b6e75b540449e92b4886f43607fa02) |

Disabled checkout credential persistence in the isolated IAP, Cloud Run test and sandbox source jobs. Restricted the sandbox source job to repository read access. The source archive already excludes Git metadata. The existing CI contract suite now checks external action revisions, checkout credential persistence and the sandbox permissions.

## Verification

- Reproduced both failing assertions before making the workflow edits. They pass after the edits. All 177 targeted Node tests passed. The portable Apple suite passed 47 tests and deferred its three macOS tests to the hosted runner.
- Compared parsed workflow structures to the base. All 106 external action calls use fixed commits and all 33 checkouts discard credentials. No other job behavior changed. Actionlint 1.7.12 passed all 28 workflows with the repository runner label.
- The local offline zizmor 1.33.1 scan reported 22 high, four medium and 15 low findings on the base. The follow-up has zero high, zero medium and 15 low findings. The remaining suggestions cover eight existing relative references to local actions or workflows and seven isolated package installs. These installs specify exact tool versions and disable install scripts. The scan still returns a nonzero status for those suggestions. No scan exclusions were added. The local composite action was also scanned and returned no findings.
- Keep the current PR checks and any required reviews in place. The sandbox source job only runs on its named feature branch. Its workflow was inspected and tested locally without pushing to that branch.

## Ownership and rollback

Codex prepared these changes for separate review. Update pins deliberately against verified releases. If a pin causes a regression, use a reviewed PR to replace it with a known-good commit and repeat the checks. If private source access ever becomes necessary, use the narrowest operation-specific token and retain the disposable checkout. No merge or production action is authorized by this follow-up. A later merge changes the candidate fingerprint and requires rechecking applicable evidence.
