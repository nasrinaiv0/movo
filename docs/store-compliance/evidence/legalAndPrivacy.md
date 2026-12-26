# Legal disclosures and privacy

> **Snapshot of 18 December 2026.** This describes commit 26d01f9 and is kept as a record. "Pending" below was the state on that day. The current decisions are in the [Apple register](../../app-store/submission-evidence.json) and the [store register](../evidence.json).

**Pending review** · MOVO · 18 December 2026 · [Source inspected](https://github.com/nasrinaiv0/movo/commit/26d01f9e0112a7d48a0c75105956e2171c70de2f)

## Findings

The listing names https://movo.nasrinai.com/privacy and https://movo.nasrinai.com/terms. Both returned HTTP 200 with the expected titles during the 18 December check. The source map covers account identity, financial records, Friends content, AI prompts, receipts, audio, purchase verification and diagnostics. Reachability alone does not establish that the pages match the deployed app.

## Source material

- [public/privacy.html](https://github.com/nasrinaiv0/movo/blob/26d01f9e0112a7d48a0c75105956e2171c70de2f/public/privacy.html)
- [public/terms.html](https://github.com/nasrinaiv0/movo/blob/26d01f9e0112a7d48a0c75105956e2171c70de2f/public/terms.html)
- [docs/store-compliance/PROVIDER_AND_PRIVACY_REVIEW.md](https://github.com/nasrinaiv0/movo/blob/26d01f9e0112a7d48a0c75105956e2171c70de2f/docs/store-compliance/PROVIDER_AND_PRIVACY_REVIEW.md)
- [src/lib/aiConsent.js](https://github.com/nasrinaiv0/movo/blob/26d01f9e0112a7d48a0c75105956e2171c70de2f/src/lib/aiConsent.js)

## Evidence still required

Compare signed-binary traffic and SDK behavior to each disclosed purpose. Identify providers, legal basis, opt-in, sharing, transfers, retention and erasure. Validate localized texts, revision dates and renewed acceptance with qualified reviewers. Confirm the final pages and support contact are reachable.

Before approval, replace this section with a redacted record of the check, its date, the responsible party, scope, result and remaining limitations. Keep private contracts, personal data and credentials outside this public repository.
