# Commercial assets and market data

> **Snapshot of 18 December 2026.** This describes commit 26d01f9 and is kept as a record. "Pending" below was the state on that day. The current decisions are in the [Apple register](../../app-store/submission-evidence.json) and the [store register](../evidence.json).

**Pending review** · MOVO · 18 December 2026 · [Source inspected](https://github.com/nasrinaiv0/movo/commit/26d01f9e0112a7d48a0c75105956e2171c70de2f)

## Findings

The stocks integration names Twelve Data. Crypto pricing references CoinBeacon and Binance. The provider inventory also identifies Frankfurter and ExchangeRate-API. The Apple original-only build excludes four media directories. This exclusion does not establish Android asset clearance or a right to redistribute market data.

## Source material

- [api/crypto.js](https://github.com/nasrinaiv0/movo/blob/26d01f9e0112a7d48a0c75105956e2171c70de2f/api/crypto.js)
- [api/stocks.js](https://github.com/nasrinaiv0/movo/blob/26d01f9e0112a7d48a0c75105956e2171c70de2f/api/stocks.js)
- [docs/store-compliance/PROVIDER_AND_PRIVACY_REVIEW.md](https://github.com/nasrinaiv0/movo/blob/26d01f9e0112a7d48a0c75105956e2171c70de2f/docs/store-compliance/PROVIDER_AND_PRIVACY_REVIEW.md)
- [scripts/prepare-app-store-assets.cjs](https://github.com/nasrinaiv0/movo/blob/26d01f9e0112a7d48a0c75105956e2171c70de2f/scripts/prepare-app-store-assets.cjs)

## Evidence still required

For each enabled source, record contract scope, plan, external display, caching, redistribution, attribution and territories. Verify Android and Apple artwork and software licenses separately. List any disabled content and verify its exclusion from the shipping version. Escalate unknown rights to the owner.

Before approval, replace this section with a redacted record of the check, its date, the responsible party, scope, result and remaining limitations. Keep private contracts, personal data and credentials outside this public repository.
