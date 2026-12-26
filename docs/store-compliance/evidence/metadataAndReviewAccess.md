# Listing accuracy and reviewer access

> **Snapshot of 18 December 2026.** This describes commit 26d01f9 and is kept as a record. "Pending" below was the state on that day. The current decisions are in the [Apple register](../../app-store/submission-evidence.json) and the [store register](../evidence.json).

**Pending review** · MOVO · 18 December 2026 · [Source inspected](https://github.com/nasrinaiv0/movo/commit/26d01f9e0112a7d48a0c75105956e2171c70de2f)

## Findings

The proposed product name, English descriptions and support contact are in metadata.json. The metadata structure check passed. On 18 December, privacy, terms and account deletion returned HTTP 200 with the expected titles. https://movo.nasrinai.com/support.html returned HTTP 404 twice. The extensionless route displayed the app title rather than the dedicated support title. The support page is present in the candidate web package.

Local support.html SHA-256 was `d6b9e87d50f0ff4bb307efce6ff03e1bc2b04f8e65b19d9ca3ea215be5de976e`.

## Source material

- [docs/store-compliance/metadata.json](https://github.com/nasrinaiv0/movo/blob/26d01f9e0112a7d48a0c75105956e2171c70de2f/docs/store-compliance/metadata.json)
- [public/support.html](https://github.com/nasrinaiv0/movo/blob/26d01f9e0112a7d48a0c75105956e2171c70de2f/public/support.html)
- [docs/app-store/APP_REVIEW_PACKET.md](https://github.com/nasrinaiv0/movo/blob/26d01f9e0112a7d48a0c75105956e2171c70de2f/docs/app-store/APP_REVIEW_PACKET.md)

## Evidence still required

Verify the support page on the approved deployment, test contact delivery and retest all public links. Check each locale, pricing, trial terms, screenshots and feature claims. Document a fictional reviewer journey from launch through sign-in and subscription features. Supply any reviewer login only through the stores’ private fields.

Before approval, replace this section with a redacted record of the check, its date, the responsible party, scope, result and remaining limitations. Keep private contracts, personal data and credentials outside this public repository.
