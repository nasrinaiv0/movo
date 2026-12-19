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

## Reconcile main after PR 501

2026-12-19 · Codex · [#500](https://github.com/nasrinaiv0/movo/pull/500). The owner authorized resolution and merge of #500 and #502 after their checks pass. [#501](https://github.com/nasrinaiv0/movo/pull/501) merged into main at [3d47df7](https://github.com/nasrinaiv0/movo/commit/3d47df7e725d63444e3a2291a17fcf0d2508a600). The branches both prepended entries to `docs/PR_PROGRESS.md`. Keep both entries and compare the entire earlier history with the common ancestor. All six other upstream files match the merged #501 bytes. The XML command and its tests match [48f8ebd](https://github.com/nasrinaiv0/movo/commit/48f8ebdf5a39d8701388060fa21fc4d784b4ba42). No code edits in the conflict resolution.

The [previous two Mac runs](https://github.com/nasrinaiv0/movo/actions/runs/50526614806) passed 23 Python cases each, including the XML round trip. In the combined working tree all 92 Node release and reporting cases, 21 local Python cases, 12 wearable checks, five workflow lints, readiness, packaging and metadata passed. Two cases require macOS. Require new CI on the resolved branch before merging, then bring the actual main commit into [#502](https://github.com/nasrinaiv0/movo/pull/502) and repeat its native checks. No account, app data, privacy, signing material or delivery change. Revert the XML change separately through a reviewed PR if necessary. Keep the #501 reporting work and hold production dispatches.
