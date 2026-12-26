# Apple · Signed device and backend acceptance

> **Snapshot of 18 December 2026.** This describes commit 26d01f9 and is kept as a record. "Pending" below was the state on that day. The current decisions are in the [Apple register](../submission-evidence.json) and the [store register](../../store-compliance/evidence.json).

**Pending review** · MOVO · 18 December 2026 · [Source inspected](https://github.com/nasrinaiv0/movo/commit/26d01f9e0112a7d48a0c75105956e2171c70de2f)

## Findings

This submission-stage check follows signing. The inspected build included the configured public cloud origin. Simulator tests exercised guest navigation, planning and deep-link entitlement checks. Neither verifies a distribution-signed device connected to the live service.

## Source material

- [docs/app-store/GITHUB_IPA_RELEASE.md](https://github.com/nasrinaiv0/movo/blob/26d01f9e0112a7d48a0c75105956e2171c70de2f/docs/app-store/GITHUB_IPA_RELEASE.md)
- [scripts/check-bundled-cloud-config.cjs](https://github.com/nasrinaiv0/movo/blob/26d01f9e0112a7d48a0c75105956e2171c70de2f/scripts/check-bundled-cloud-config.cjs)
- [ios/App/UITests/MOVOAcceptance.swift](https://github.com/nasrinaiv0/movo/blob/26d01f9e0112a7d48a0c75105956e2171c70de2f/ios/App/UITests/MOVOAcceptance.swift)

## Evidence still required

Record the signed artifact digest, version and build, device and OS matrix, reviewer and date. Verify sign-in, session expiry, offline return, authorized cloud sync, owner isolation, receipt capture and the paired Watch on approved test accounts. Record redacted results and unresolved failures.

Before approval, replace this section with a redacted record of the check, its date, the responsible party, scope, result and remaining limitations. Keep private contracts, personal data and credentials outside this public repository.
