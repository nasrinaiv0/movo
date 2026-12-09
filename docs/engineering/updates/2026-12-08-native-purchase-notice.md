# 2026-12-08 — Native purchase source notice

Contributor: Codex. Baseline `b149d9aab2f8ae6b4b61cc64e037bf9ec06646da`.

## Purpose

The checked-in third-party notices listed Capgo Native Purchases 8.9.6 while the application locks and installs 8.10.0. The regular web build copies this file into the Android WebView bundle. The iOS build regenerates it, and the App Store review packet cited the older version.

## Changes

- Regenerated `public/third-party-notices.txt` from the existing lockfile and installed dependencies. The Native Purchases version and source package URL now match the distributed version.
- Updated `docs/app-store/APP_REVIEW_PACKET.md` to cite Native Purchases 8.10.0.
- Added a check in `scripts/check-app-store-rights.test.cjs` for the locked version and source package URL of Capgo App Attest and Native Purchases.

## Validation

The new check failed on the committed 8.9.6 notice and passed after regeneration. On Linux with Node 26.14.0, the iOS distribution and asset-rights suites passed all 12 assertions. The iOS source release readiness script also passed. The notice generator reported complete license and provenance entries for the installed packages.

## Security and rollout

The change updates public dependency attribution and its packaging test. Rollback is a revert of this commit. Hosted checks for this change and owner-reviewed license and signing evidence are pending.
