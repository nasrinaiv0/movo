# Google Play Data safety and financial features

> **Snapshot of 18 December 2026.** This describes commit 26d01f9 and is kept as a record. "Pending" below was the state on that day. The current decisions are in the [Apple register](../../app-store/submission-evidence.json) and the [store register](../evidence.json).

**Pending review** · MOVO · 18 December 2026 · [Source inspected](https://github.com/nasrinaiv0/movo/commit/26d01f9e0112a7d48a0c75105956e2171c70de2f)

## Findings

The source manifest requests internet access, camera, audio recording, audio settings and billing. Backup is disabled. The listing proposes adult financial recordkeeping. A permission declaration alone cannot determine actual data collection or sharing.

## Source material

- [android/app/src/main/AndroidManifest.xml](https://github.com/nasrinaiv0/movo/blob/26d01f9e0112a7d48a0c75105956e2171c70de2f/android/app/src/main/AndroidManifest.xml)
- [docs/store-compliance/metadata.json](https://github.com/nasrinaiv0/movo/blob/26d01f9e0112a7d48a0c75105956e2171c70de2f/docs/store-compliance/metadata.json)
- [docs/store-compliance/PROVIDER_AND_PRIVACY_REVIEW.md](https://github.com/nasrinaiv0/movo/blob/26d01f9e0112a7d48a0c75105956e2171c70de2f/docs/store-compliance/PROVIDER_AND_PRIVACY_REVIEW.md)

## Evidence still required

Inspect merged permissions and actual network behavior for phone and Wear builds. Reconcile account, finance, social, receipt, audio, AI, integrity and billing data with the Data safety questionnaire. Confirm encryption, deletion, required versus optional processing, sharing, age, content rating and all applicable financial feature declarations.

Before approval, replace this section with a redacted record of the check, its date, the responsible party, scope, result and remaining limitations. Keep private contracts, personal data and credentials outside this public repository.
