# Diagnose Apple distribution verification and build with existing signing material

2026-12-19 · Codex · `fix/apple-distribution-verification-20261219`

## Incident and scope

[Production job 155877087301](https://github.com/nasrinaiv0/movo/actions/runs/50518101103/job/155877087301) ran on [ee04a96](https://github.com/nasrinaiv0/movo/commit/ee04a96fa28039afaf6781ba1664cd4e3e965949) after [#498](https://github.com/nasrinaiv0/movo/pull/498). It got past provisioning, archive and export. Several iPhone checks shared a single error, so the log alone cannot identify which failed. The workflow stopped before Apple validation and artifact storage. [#497](https://github.com/nasrinaiv0/movo/pull/497) remains merged. [#493](https://github.com/nasrinaiv0/movo/pull/493) is a separate draft.

## Changes and safety

- In `scripts/apple-release/release.py`, check frameworks and the Watch first. Keep strict verification of every framework and deep strict verification of both apps. Pass the optional certificate prefix on the option itself and read a fresh leaf from a private directory for each target. Require the same selected identity, embedded profile bytes and UUID.
- In `scripts/apple-release/signing.py`, label tool, certificate, profile, entitlement and App Attest failures. Only fixed target names, known entitlement names or positions and safe error text reach the log. Keep subprocess output, arbitrary keys, paths, identity details, profile contents and signed values private.
- In `.github/workflows/apple-app-store-release.yml` and `scripts/apple-release/provision.cjs`, an optional `reuse_only` dispatch disables certificate and profile creation and TestFlight delivery for that build. Existing defaults, protected environments, CI, automatic numbering and online validation remain. README, the [Apple guide](../../app-store/GITHUB_IPA_RELEASE.md) and [owner guide](../../store-compliance/OWNER_RELEASE.md) explain the option. No app, data, database, permission or credential changes.

## Evidence

- Added failing fixtures before the repair. `scripts/apple-release/test_release.py` now exercises each target, strict flags, wrong or missing leaves, profiles, invalid grants, malformed entitlement output, diagnostic redaction, cleanup and suppression of failed artifacts. Locally 21 tests passed. One macOS-only test compares the leaf to the public signature of Apple's codesign tool and reports whether a separate prefix works. It needs a hosted Mac.
- `scripts/apple-release/automatic.test.cjs`, `scripts/apple-release/release.test.cjs` and `scripts/check-movo-release-ci.test.cjs` exercise the no-write option and delivery guard. The release suite passed 80 tests. The wearable contract passed 12 checks. Five workflow files passed actionlint.
- Locked npm 11.19.1 install, both dependency audits, advisory baseline, typecheck, 2,515 web tests, App Store web build, bundled cloud checks, Capacitor iOS sync, iOS readiness, packaging rights, Apple build metadata, native project generation and 52 bundled web checks passed. The rights check first lacked the App Store asset manifest in a previous web build and passed after building in the workflow's order.

## Remaining checks and rollback

Record hosted results on the PR for the exact head. Require protected main checks before the requested production download. Select `reuse_only` and stop on any missing signing material. Verify the artifact and checksum before handoff. No TestFlight, submission, physical device acceptance, new issuance or account changes are included. On failure preserve the first safe message and stop. Revert the affected change by reviewed PR if needed. Avoid dispatching an older workflow that could create resources or deliver to TestFlight.
