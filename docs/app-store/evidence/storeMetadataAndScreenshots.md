# Apple · Listing and screenshots

> **Snapshot of 18 December 2026.** This describes commit 26d01f9 and is kept as a record. "Pending" below was the state on that day. The current decisions are in the [Apple register](../submission-evidence.json) and the [store register](../../store-compliance/evidence.json).

**Pending review** · MOVO · 18 December 2026 · [Source inspected](https://github.com/nasrinaiv0/movo/commit/26d01f9e0112a7d48a0c75105956e2171c70de2f)

## Findings

The draft specifies en-US, Finance, an 18+ override, and the subtitle “Track spending and budgets”. On 18 December 2026, the listed privacy, terms and deletion URLs returned HTTP 200 with matching page titles. The listed support URL returned HTTP 404 twice. The extensionless /support returned the application shell. Local packaging included support.html.

[Simulator checks](https://github.com/nasrinaiv0/movo/actions/runs/50371926791) passed four tests per device on the inspected revision. Test attachments demonstrate the guest flow only. They are not a final store screenshot set.

## Source material

- [docs/store-compliance/metadata.json](https://github.com/nasrinaiv0/movo/blob/26d01f9e0112a7d48a0c75105956e2171c70de2f/docs/store-compliance/metadata.json)
- [public/support.html](https://github.com/nasrinaiv0/movo/blob/26d01f9e0112a7d48a0c75105956e2171c70de2f/public/support.html)
- [docs/app-store/APP_REVIEW_PACKET.md](https://github.com/nasrinaiv0/movo/blob/26d01f9e0112a7d48a0c75105956e2171c70de2f/docs/app-store/APP_REVIEW_PACKET.md)
- [ios/App/UITests/MOVOAcceptance.swift](https://github.com/nasrinaiv0/movo/blob/26d01f9e0112a7d48a0c75105956e2171c70de2f/ios/App/UITests/MOVOAcceptance.swift)

## Evidence still required

Recheck the support URL and the other public links on the actual deployed site. Confirm the descriptions, categories, age rating, capabilities, contact route, locales and reviewer access against the store record. Supply approved screenshots for required devices and languages from the actual release configuration with fictional data. Identify their file hashes and confirm depicted features are available.

Before approval, replace this section with a redacted record of the check, its date, the responsible party, scope, result and remaining limitations. Keep private contracts, personal data and credentials outside this public repository.
