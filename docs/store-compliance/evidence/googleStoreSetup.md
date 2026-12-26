# Play Console setup and upload identity

> **Snapshot of 18 December 2026.** This describes commit 26d01f9 and is kept as a record. "Pending" below was the state on that day. The current decisions are in the [Apple register](../../app-store/submission-evidence.json) and the [store register](../evidence.json).

**Pending review** · MOVO · 18 December 2026 · [Source inspected](https://github.com/nasrinaiv0/movo/commit/26d01f9e0112a7d48a0c75105956e2171c70de2f)

## Findings

The [Play attempt](https://github.com/nasrinaiv0/movo/actions/runs/50381986352) reported missing PLAY_UPLOAD_CERT_SHA256 and MOVO_COMPLIANCE_REVIEW_PUBLIC_KEY. It stopped before production signing. [Test AAB v14](https://github.com/nasrinaiv0/movo/actions/runs/50381322992) used a disposable certificate. Its run number and certificate cannot establish the production upload identity or next available version.

## Source material

- [.github/workflows/google-play-release.yml](https://github.com/nasrinaiv0/movo/blob/26d01f9e0112a7d48a0c75105956e2171c70de2f/.github/workflows/google-play-release.yml)
- [scripts/app-icons/play-version-preflight.cjs](https://github.com/nasrinaiv0/movo/blob/26d01f9e0112a7d48a0c75105956e2171c70de2f/scripts/app-icons/play-version-preflight.cjs)
- [scripts/VerifyPlaySignature.java](https://github.com/nasrinaiv0/movo/blob/26d01f9e0112a7d48a0c75105956e2171c70de2f/scripts/VerifyPlaySignature.java)

## Evidence still required

In Play Console, open App integrity and locate the upload key certificate. Verify its SHA-256 with the custodian. The protected google-play-release variable PLAY_UPLOAD_CERT_SHA256 takes 64 hex digits without separators. Use the upload certificate, never the app signing certificate or a test certificate. Confirm the independent reviewer public key, package, tracks, agreements, products and notification setup. Verify the highest uploaded or reserved version across all tracks, drafts and reservations. Record a real UTC verification time within the required 24-hour window. Never infer the floor from CI.

Before approval, replace this section with a redacted record of the check, its date, the responsible party, scope, result and remaining limitations. Keep private contracts, personal data and credentials outside this public repository.
