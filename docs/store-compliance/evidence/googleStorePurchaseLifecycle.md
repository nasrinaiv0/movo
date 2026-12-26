# Google Play purchase lifecycle

> **Snapshot of 18 December 2026.** This describes commit 26d01f9 and is kept as a record. "Pending" below was the state on that day. The current decisions are in the [Apple register](../../app-store/submission-evidence.json) and the [store register](../evidence.json).

**Pending review** · MOVO · 18 December 2026 · [Source inspected](https://github.com/nasrinaiv0/movo/commit/26d01f9e0112a7d48a0c75105956e2171c70de2f)

## Findings

Submission stage. Local fixture tests for native purchases and verification passed alongside consent and deletion tests. The repository contains a store-specific notification handler and server-side entitlement tests. No purchase, store notification or production entitlement was generated in this review.

## Source material

- [api/purchases/google-notifications.js](https://github.com/nasrinaiv0/movo/blob/26d01f9e0112a7d48a0c75105956e2171c70de2f/api/purchases/google-notifications.js)
- [api/lib/purchaseVerification.js](https://github.com/nasrinaiv0/movo/blob/26d01f9e0112a7d48a0c75105956e2171c70de2f/api/lib/purchaseVerification.js)
- [src/lib/nativePurchases.test.js](https://github.com/nasrinaiv0/movo/blob/26d01f9e0112a7d48a0c75105956e2171c70de2f/src/lib/nativePurchases.test.js)
- [src/lib/purchaseVerification.test.js](https://github.com/nasrinaiv0/movo/blob/26d01f9e0112a7d48a0c75105956e2171c70de2f/src/lib/purchaseVerification.test.js)
- [supabase/tests/store_entitlements.test.sql](https://github.com/nasrinaiv0/movo/blob/26d01f9e0112a7d48a0c75105956e2171c70de2f/supabase/tests/store_entitlements.test.sql)

## Evidence still required

Using authorized Google Play test accounts, verify purchase verification, pending transactions, acknowledgement and retry, linked purchases and real-time developer notifications. Cover new purchase, replay, account switching, renewal, cancellation, grace, expiry, refund, revocation and cross-device restore. Retain redacted timestamps and resulting entitlements with no raw tokens or receipts.

Before approval, replace this section with a redacted record of the check, its date, the responsible party, scope, result and remaining limitations. Keep private contracts, personal data and credentials outside this public repository.
