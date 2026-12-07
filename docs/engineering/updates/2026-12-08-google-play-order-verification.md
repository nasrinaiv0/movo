# Keep Google Play access verification independent of order evidence

Date 2026-12-08. Contributor Codex.

The public Android config endpoint responded `200` with `enabled: true`, and the Philippine Play listing identifies the app and its in-app purchases. Neither proves the installed build's product catalog, the production Publisher API permissions, or which step failed for this user.

In `api/lib/purchaseVerification.js`, Google confirms the subscription, product, account, expiry, and state before the optional Orders API call. A failed Orders request used to reject the entire verification and prevent the `movo_iap_commit` and acknowledgement path. Limit that optional request to five seconds and leave paid rewards unverified when it fails. Keep the subscription token and account checks mandatory. Report an operation label with no provider payload. Existing verified subscription states, receipt handling, and acknowledgement rules still apply.

A synthetic regression in `src/lib/purchaseVerification.test.js` failed with `provider_order_unavailable` before the fix. All 70 tests across the five billing suites passed after it. A mismatched account remains rejected. A real Play-installed purchase or restore and a hosted build remain release checks. No production configuration or migration is required by this patch. Revert the commit to restore the previous verification behavior.
