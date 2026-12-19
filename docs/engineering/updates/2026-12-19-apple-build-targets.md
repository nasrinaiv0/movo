# Choose the Apple build target on manual dispatch

2026-12-19 · Codex · `feat/apple-build-targets-20261219`

## Request and dependencies

Keep the signed combined release as the default, support the same iOS application with no Watch payload, and make the companion independently testable on the simulator SDK. Preserve the existing **Reuse existing signing only** option. No app upload, credential changes, new identifiers or standalone Watch product.

[PR #500](https://github.com/nasrinaiv0/movo/pull/500) is open against [main 59bc473](https://github.com/nasrinaiv0/movo/commit/59bc47313b2595a99ea3c02803bccac6f15568a8). Both [hosted Mac jobs](https://github.com/nasrinaiv0/movo/actions/runs/50526614806) demonstrated that the default entitlement display failed the plist comparison and explicit XML succeeded. This branch starts at its exact [48f8ebd](https://github.com/nasrinaiv0/movo/commit/48f8ebdf5a39d8701388060fa21fc4d784b4ba42) commit. Review #500 first. The shared commit appears in the comparison against main until integrated. No second implementation of entitlement extraction. The evidence changes in #493 and #501 are separate.

## Dispatch and verification

- `.github/workflows/apple-app-store-release.yml` routes exactly two choices to the same protected release job. The existing optional TestFlight path stays confined to the default combined build, separate authorization and the original review gates. Reuse-only prevents certificate and profile creation and delivery. The iPhone-only variant is download-only.
- `scripts/apple-release/targets.cjs`, `project.cjs` and `provision.cjs` bind bundle IDs, Xcode configuration and the digested profile inventory to the selection. For iPhone only, first check the exact Watch dependency and embed phase and then detach them in the disposable project. The original scheme, device families, bundle IDs, entitlements and checked-in project stay intact. Look up only the phone registration and profile.
- `signing.py` and `release.py` scope credential installation, export mapping and SDK checks to the selected apps. Refuse unexpected or missing apps, extensions and residual Watch content in the phone-only payload. Verify nested code, distribution identity, versions, profiles and actual signed grants for each selected app, including production App Attest for iOS. Check the Watch dependency flags. `connect.cjs` checks the manifest target and verified identities before Apple validation. `summary.py` reports the selected mode.
- Watch only has a separate read-only job without signing environments, number allocation, App Store access, archive, IPA or artifact steps. `scripts/apple-release/check_targets.py` builds only MOVOWatch for watchOS Simulator, inspects the compiled executable, bundle and phone dependency, and discards the product. The result is explicitly test-only.
- `.github/workflows/ios-build.yml` uses that same Watch check. PR jobs also compile both temporary Release projects unsigned for device SDKs, check the actual app layout, artwork, identity, versions, privacy manifests and web assets. The phone-only job rejects even a separately built Watch app. Existing simulator, UI and Release checks remain.
- Updated `README.md`, [operator instructions](../../app-store/GITHUB_IPA_RELEASE.md) and [owner guidance](../../store-compliance/OWNER_RELEASE.md). No application data, account, schema, financial, permission or UI changes.

## Verification and remaining work

Local tests in `scripts/apple-release/{automatic.test.cjs,release.test.cjs,test_release.py}` and `scripts/check-movo-release-ci.test.cjs` cover incorrect target graphs, wrong and missing profiles, unexpected payloads, signing failures, companion flags, manifest substitutions and blocked delivery. Each signed mode passed the 92-test Node release suite and 29 local Python tests. Two additional Python tests require macOS. All 105 simulator tooling tests, 12 wearable checks, typecheck, 2,515 application tests, five workflow lints and both dependency audits passed. The App Store web build, cloud settings, iOS sync, release readiness, rights and metadata checks passed. Both staged projects matched the 52 generated web assets.

Record the new hosted Mac results and checks on the PR before merge. The unsigned builds and synthetic signing fixtures cannot establish eligibility for distribution or a working paired handoff. No production workflow, live Apple verification, physical-device acceptance or app delivery is authorized by this work. For rollback, hold dispatches and revert the selector commit through a reviewed PR. Retain the independent XML fix and all signing material.

## Merge main after #500

2026-12-19 · Merged main at [39aa553](https://github.com/nasrinaiv0/movo/commit/39aa553e1604a86a137f70386691569e9cf5aefb) into the selector branch at d456382. Kept both additions to the progress register, the #500 verification record and all #501 reporting changes. The selector implementation, workflows and tests are unchanged. The local Python suite passed 29 tests with two macOS-only skips after including the App Attest source plist. The tools entry point rejected an invalid target with a fixed diagnostic. Recheck CI on this merge before landing #502. No production dispatch or Apple account changes.
