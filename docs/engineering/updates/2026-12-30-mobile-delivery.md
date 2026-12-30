# Apple listing and Android artifact delivery

30 December 2026 · Codex · [Source branch](https://github.com/nasrinaiv0/movo/tree/fix/mobile-release-delivery-20261230) · Based on [#547](https://github.com/nasrinaiv0/movo/pull/547).

## Evidence

On [058a0ad](https://github.com/nasrinaiv0/movo/commit/058a0adff19d85e4b08ce569bd4bf603e82a97bd), [Apple build history](https://github.com/nasrinaiv0/movo/actions/runs/52733826233) confirmed iOS 1.0 was rejected and editable. Both [repair](https://github.com/nasrinaiv0/movo/actions/runs/52734017153) and [read-only verification](https://github.com/nasrinaiv0/movo/actions/runs/52734265913) returned HTTP 400 while reading the listing. The old error omitted the endpoint. It did not establish which field Apple rejected or confirm any change.

The existing production AAB workflow had only a GitHub download destination but no explicit distribution choice. A dispatch was blocked before GitHub could start a run because its delivery mode was ambiguous to the caller. Preserve automatic numbering and a single default with no new setup.

## Changes

- `scripts/apple-release/listing.cjs` uses the same narrow app lookup as the working Apple build query, verifies the license separately and follows the default localization pages. If the linkage endpoint returns 400 or 404, the workflow reads the exact MOVO app with the relationship included. Both paths require explicit null linkage. A custom license, missing proof, access failure, mismatched app or concurrent description edit stops repair. Failed inventory reads report the stage without the response body.
- `.github/workflows/google-play-release.yml` offers only **Download AAB only**. Invalid input stops the build before it reads signing secrets. The seasonal caller keeps its pinned inputs. The sole signed output is a GitHub artifact available for seven days. No Play publishing integration was added.
- `README.md`, `docs/store-compliance/OWNER_RELEASE.md` and `docs/store-compliance/README.md` cover manual downloads, diagnostics and license verification.

## Validation

The existing 56 focused tests passed before the change. New assertions in `scripts/apple-release/listing.test.cjs` and `scripts/check-movo-release-ci.test.cjs` reproduced missing controls. All 59 focused cases then passed, including rejected distribution choices, inaccessible licenses and redacted HTTP errors. The wider run passed 199 Node tests and 67 Python tests. Three Mac-only cases were skipped on Linux. Actionlint passed on the Android production, test, seasonal and Apple listing workflows. The older linter does not understand the existing GitHub `queue: max` option on the separate IPA workflow. Its queue is unchanged.

An isolated simulation exercised two pages of four locales with the real listing client. The read-only pass made no edits. Repair added three missing links, kept one existing URL and checked all four afterward. A custom license resulted in no writes.

## Release checks and rollback

No change to the client, backend, database, access rules, signing identities, credentials or legal declarations. After reviewed main passes, verify Apple’s live listing and every language, confirm the signed bundle and compare its upload certificate and version in Play Console before any separate authorization to upload. Keep store review submission and device testing separate. No public approval follows from a successful build.

Revert this change through a reviewed PR to restore the earlier request shapes and implicit download workflow. A revert cannot undo an App Store metadata edit. Verify each affected description in App Store Connect before making any further changes.

## Apple delivery queue

30 December 2026 · Codex · [#548](https://github.com/nasrinaiv0/movo/pull/548). The [release job](https://github.com/nasrinaiv0/movo/actions/runs/52733984693/job/163210535396) signed and verified 1.0.44. The [upload job](https://github.com/nasrinaiv0/movo/actions/runs/52733984693/job/163220140766) waited for the shared Xcode 27 pool, ran zero steps and ended with a hosted-runner acquisition failure. [Apple history](https://github.com/nasrinaiv0/movo/actions/runs/52741949167) still showed 1.0.39 as the newest build or pending delivery.

[Apple documents separate requirements for building and uploading](https://developer.apple.com/help/app-store-connect/manage-builds/upload-builds/). The [standard Mac image](https://github.com/actions/runner-images/blob/main/images/macos/macos-26-Readme.md) provides Xcode 26.6. Both [Mobile Safari jobs](https://github.com/nasrinaiv0/movo/actions/runs/52663074585) acquired this runner type. In `.github/workflows/apple-app-store-release.yml`, keep signing and all compilation on Xcode 27.3 and move only the delivery job to `macos-26-intel`. Require an executable Apple upload tool before authorization. The workflow lock, protected environment, owner identity, main checks, exact same-run artifact, signed payload, privacy checks, audience, version, Apple history and first-attempt rule still apply. See [the release guide](../../app-store/GITHUB_IPA_RELEASE.md).

The updated runner assertions in `scripts/check-movo-release-ci.test.cjs` and `scripts/test-ios-toolchain.py` failed against the previous queue policy. They passed with the split, including missing and non-executable upload tool cases. In total 211 Node and 76 Python tests passed, with three Mac-only skips on Linux. The same existing Actionlint diagnostic occurred on the signing job before and after the change. GitHub and a fresh protected delivery must confirm the real runner and Apple result.

No new credentials, app data, grants, database changes or automatic retries. Before a fresh dispatch check current main, other uploads and Apple history. Never resubmit accepted bytes to resolve an export question. A reviewed revert returns the delivery job to the shared Xcode queue without altering a signed file or an Apple receipt.
