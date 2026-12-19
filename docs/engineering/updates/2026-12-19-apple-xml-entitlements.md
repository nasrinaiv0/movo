# Request signed entitlements as XML for iPhone and Watch

19 December 2026 · Codex · `fix/apple-xml-entitlements-20261219`

## Evidence

[PR #499](https://github.com/nasrinaiv0/movo/pull/499) merged as [59bc473](https://github.com/nasrinaiv0/movo/commit/59bc47313b2595a99ea3c02803bccac6f15568a8). Both [PR](https://github.com/nasrinaiv0/movo/actions/runs/50520751324) and [merged](https://github.com/nasrinaiv0/movo/actions/runs/50523741085) simulator jobs reproduced the separate certificate prefix failure and verified the corrected leaf extraction. All four Mac builds agreed on all 52 web hashes. [Draft #493](https://github.com/nasrinaiv0/movo/pull/493) remains independent.

The owner dispatched [production run 14](https://github.com/nasrinaiv0/movo/actions/runs/50525218858/job/155899231403) using existing signing material with upload disabled. Version 1.0 build 1.0.13 passed the Watch signature, leaf and profile comparisons. The new check reported an invalid Watch signed entitlements plist. The job cleaned up, saved no IPA and skipped TestFlight. It stopped before checking the phone's own entitlements. The log exposed no claims.

The [codesign manual](https://keith.github.io/xcode-man-pages/codesign.1.html) documents an abstract default display. A dash selects standard output. XML output requires the format switch. Parsing that default as a plist can reject an otherwise valid signature.

## Changes and security

`scripts/apple-release/release.py` requests `codesign -d --entitlements - --xml` for both exported apps. It still rejects failed extraction, empty output, malformed dictionaries, debugging, wrong identifiers, missing required App Attest and claims outside the embedded profile. No substitution of profile data for signed claims. [Operator guidance](../../app-store/GITHUB_IPA_RELEASE.md#troubleshooting-and-rollback) distinguishes an output format problem from an entitlement mismatch. No app, dependency, data, permission, workflow or credential changes.

## Verification and rollback

`scripts/apple-release/test_release.py` asserts the exact tool invocation for iPhone and Watch and rejects the human-readable format without logging its contents. A Mac-only test compiles an inert temporary executable, signs it ad hoc, checks it strictly and compares both display modes against known typed claims. No protected keys or profile access. Locally the revised tests caught the old invocation, then 21 Python tests passed. Two require macOS. All 80 Node release tests, 12 wearable checks, five workflow lints, readiness, cloud, App Store asset rights, store metadata and reuse-only checks passed.

Record exact-head and subsequent main CI results on the PR. Require a new production download with existing credentials only, signed artifact checks and no delivery. No physical device acceptance is claimed. If the extraction contract changes again, hold the build, compare the Mac fixture with the tool's documented format and revert this change through a reviewed PR if necessary. Never skip grant verification or rotate a signing identity for a formatting problem.
