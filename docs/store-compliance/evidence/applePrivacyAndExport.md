# Apple privacy and export review

> **Snapshot of 18 December 2026.** This describes commit 26d01f9 and is kept as a record. "Pending" below was the state on that day. The current decisions are in the [Apple register](../../app-store/submission-evidence.json) and the [store register](../evidence.json).

**Pending review** · MOVO · 18 December 2026 · [Source inspected](https://github.com/nasrinaiv0/movo/commit/26d01f9e0112a7d48a0c75105956e2171c70de2f)

## Findings

The app privacy manifest declares UserDefaults with reason CA92.1. The provider review maps optional connected features and billing. This single manifest cannot establish SDK coverage, tracking practices or encryption classification for the complete app and companion.

## Source material

- [ios/App/App/PrivacyInfo.xcprivacy](https://github.com/nasrinaiv0/movo/blob/26d01f9e0112a7d48a0c75105956e2171c70de2f/ios/App/App/PrivacyInfo.xcprivacy)
- [docs/store-compliance/PROVIDER_AND_PRIVACY_REVIEW.md](https://github.com/nasrinaiv0/movo/blob/26d01f9e0112a7d48a0c75105956e2171c70de2f/docs/store-compliance/PROVIDER_AND_PRIVACY_REVIEW.md)
- [docs/app-store/GITHUB_IPA_RELEASE.md](https://github.com/nasrinaiv0/movo/blob/26d01f9e0112a7d48a0c75105956e2171c70de2f/docs/app-store/GITHUB_IPA_RELEASE.md)

## Evidence still required

Inspect the final privacy report including dependencies and Watch. Verify required-reason APIs, categories, purposes, linkage, tracking and third-party sharing against observed traffic. Confirm encryption and export answers with the authorized owner and record the App Store Connect submission references.

Before approval, replace this section with a redacted record of the check, its date, the responsible party, scope, result and remaining limitations. Keep private contracts, personal data and credentials outside this public repository.
