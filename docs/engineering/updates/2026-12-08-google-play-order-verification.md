# Keep Google Play access verification independent of order evidence

Date 2026-12-08. Contributor Codex.

The public Android config endpoint responded `200` with `enabled: true`, and the Philippine Play listing identifies the app and its in-app purchases. Neither proves the installed build's product catalog, the production Publisher API permissions, or which step failed for this user.

In `api/lib/purchaseVerification.js`, Google confirms the subscription, product, account, expiry, and state before the optional Orders API call. A failed Orders request used to reject the entire verification and prevent the `movo_iap_commit` and acknowledgement path. Limit that optional request to five seconds and treat an unavailable response as unknown payment evidence. The fenced commit keeps prior paid evidence only for the same active production account, subscription, product, and order. The subscription token and account checks remain mandatory, and logging uses an operation label with no provider payload.

A synthetic regression in `src/lib/purchaseVerification.test.js` failed with `provider_order_unavailable` before the fix. All 70 tests across the five billing suites passed after it. A mismatched account remains rejected. A real Play-installed purchase or restore and a hosted build remain release checks. No production configuration or migration is required by this patch. Revert the commit to restore the previous verification behavior.

## Android product catalog

The owner's catalog confirmed a separate pre-checkout failure. MOVO configured `annual`, `monthly`, and `annual` for Gold annual, Platinum monthly, and Platinum annual. Play currently serves `gold-annual`, `platinum-monthly`, and `platinum-annual`. The catalog rejected those rows before rendering a usable quote, even though their product IDs were already correct.

Update the shared catalog and keep the strict product, base-plan, and live-token checks. Promotions remain separate from the quote used for checkout. An inactive or ineligible promotion does not prevent a base-plan purchase. A synthetic test using the owner's active catalog reproduced one match out of four and now passes with four. All 92 tests in seven billing suites passed. A Play-distributed Android build is still needed to validate the new IDs on device. Revert the catalog commit to restore the previous IDs.
