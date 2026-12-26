# App Store Connect setup

> **Snapshot of 18 December 2026.** This describes commit 26d01f9 and is kept as a record. "Pending" below was the state on that day. The current decisions are in the [Apple register](../../app-store/submission-evidence.json) and the [store register](../evidence.json).

**Pending review** · MOVO · 18 December 2026 · [Source inspected](https://github.com/nasrinaiv0/movo/commit/26d01f9e0112a7d48a0c75105956e2171c70de2f)

## Findings

The phone and tablet share the application ID and marketing version 1.0. The Watch companion uses `com.nasrinai.movo.watchkitapp`. [The production attempt](https://github.com/nasrinaiv0/movo/actions/runs/50381948837) stopped before signing. The review key and signature were absent, the rights and review records were incomplete and a newer simulator run was pending.

## Source material

- [docs/app-store/GITHUB_IPA_RELEASE.md](https://github.com/nasrinaiv0/movo/blob/26d01f9e0112a7d48a0c75105956e2171c70de2f/docs/app-store/GITHUB_IPA_RELEASE.md)
- [.github/workflows/apple-app-store-release.yml](https://github.com/nasrinaiv0/movo/blob/26d01f9e0112a7d48a0c75105956e2171c70de2f/.github/workflows/apple-app-store-release.yml)
- [scripts/apple-release/connect.cjs](https://github.com/nasrinaiv0/movo/blob/26d01f9e0112a7d48a0c75105956e2171c70de2f/scripts/apple-release/connect.cjs)

## Evidence still required

Confirm one App Store record, agreements, team and app identifiers, capabilities, certificate and profile bindings, latest builds and pending uploads, subscription products and notification endpoints. Verify the authorized reviewer key fingerprint in apple-app-store-release. Keep TestFlight authorization separate.

Before approval, replace this section with a redacted record of the check, its date, the responsible party, scope, result and remaining limitations. Keep private contracts, personal data and credentials outside this public repository.
