# Gold Monthly uses a separate Apple product identifier

28 December 2026 · Codex · `fix/apple-gold-monthly-v2` from `0444327`

The owner confirmed Apple Gold Monthly is `com.nasrinai.movo.pro.monthly.v2`. The [earlier lookup](https://github.com/nasrinaiv0/movo/actions/runs/52387409545) checked only the unsuffixed ID. That ID remains the Google Play product on base plan `monthly`. The other three products are unchanged.

## Implementation

- `src/lib/store-products.json` carries the Apple override. `storeProducts.js` and `nativePurchases.js` use it for StoreKit lookup, localized quotes, trial eligibility and checkout. Both Apple identifiers remain recognizable for interrupted transactions and restore.
- `api/lib/purchaseVerification.js` and `api/purchases/apple-notifications.js` recognize v2 only on Apple, including refund handling. The original identifier from the verified transaction is retained. Gold grants no additional companion privileges. Google Play keeps its existing product, plan and offer-token checks.
- The owner billing API and console report the two product IDs separately. Apple verification history for the old ID cannot mark v2 as seen. The protected Apple lookup reads the same catalog. The setup guide now documents both IDs and live quotes.

## Evidence and release order

Before implementation, regression tests reproduced the old StoreKit request, skipped v2 restore, rejected Apple receipt, stale owner catalog and wrong lookup target. The Android control already passed. All payment fixtures are synthetic.

Local checks passed for all 3,485 Jest tests in 416 suites, 59 Apple release tests, TypeScript, App Store web asset packaging and eight isolated pricing layouts.

No migrations, authorization changes, real purchases, credentials, store mutations, signing or deployment. The release environment allows a live lookup only from reviewed main. After approval and merge, run the Apple lookup and verify app 6848014802, group, duration and availability. Deploy the verifier before distributing a new iOS build. Exercise StoreKit sandbox purchase, renewal, restore and revocation and a Play license test on signed binaries. This change cannot update the binary already uploaded to Apple or identify which build is attached to review.

## Rollback

Before any v2 distribution, revert this PR through review. Once v2 receipts exist, preserve server verification, refunds and restore for both IDs even if new checkout is paused. No data rollback is required.
