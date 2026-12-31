# MOVO Store Billing — implementation and console setup

Implementation: Native StoreKit 2 and Google Play Billing through @capgo/native-purchases (Capacitor 8).
Server authority: Apple-signed transaction JWS and Google Play Developer API subscription verification.
Entitlements: public.movo_store_entitlements; no client-side purchase state grants access.

## Product catalogue

The keys in `src/lib/store-products.json` are Google Play IDs. StoreKit uses `appleProductId` where specified. A previous Apple Gold Monthly ID remains valid for verified receipts and restores only.

| Plan | App Store ID | Google Play ID | Play base plan |
|---|---|---|---|
| Gold monthly | com.nasrinai.movo.pro.monthly.v2 | com.nasrinai.movo.pro.monthly | monthly |
| Gold annual | com.nasrinai.movo.pro.annual | com.nasrinai.movo.pro.annual | gold-annual |
| Platinum monthly | com.nasrinai.movo.proplus.monthly | com.nasrinai.movo.proplus.monthly | platinum-monthly |
| Platinum annual | com.nasrinai.movo.proplus.annual | com.nasrinai.movo.proplus.annual | platinum-annual |

Checkout requires a live quote from the device’s store. Configure localized prices, renewals, grace periods, tax and availability in each store console. If the quote is missing, retry the catalog request. Never display a cached or fixed price.

Before distributing a build that sells Apple Gold Monthly v2, deploy the matching verifier and check the exact identifier, subscription group, monthly duration and availability for MOVO in App Store Connect. Test the purchase and restore on a signed build. Existing binaries keep the product IDs bundled when they were built.

## Gold introductory trial

The store decides whether a customer gets a trial. For each intended Gold product and territory, use a one-month free introductory offer in App Store Connect or a Play Console acquisition offer with a single free month followed by the regular recurring price. Verify the Play offer belongs to the matching base plan. Set trial eligibility in the store.

MOVO advertises the free month only for a live eligible offer with a renewal quote. The app checks the offer again before checkout. A lost offer stops that checkout. StoreKit applies the eligible introduction and Play requires the selected offer token. A standard paid quote must never be presented as a trial. Test both eligible and returning accounts on each store, including the renewal price, cancellation and restore.

The retired trial endpoint returns HTTP 410. Keep client execution of `claim_movo_trial(text)` revoked. Previously granted access retains its recorded expiration.

## Required server environment variables

- SUPABASE_URL
- SUPABASE_ANON_KEY
- SUPABASE_SERVICE_ROLE_KEY (server-only; never REACT_APP_ prefixed)
- Apple Root CA G3 is pinned in `api/lib/certs/apple-root-g3.json`. Environment variables cannot replace the trust anchor.
- APPLE_APP_ID — numeric App Store app ID; required for production JWS verification.
- APPLE_IAP_SIGNING_KEY / APPLE_IAP_KEY_ID / APPLE_IAP_ISSUER_ID — App Store Connect In-App Purchase server API credentials for current transaction status.
  Use the matching **In-App Purchase** key, key ID and issuer ID from App Store Connect. Upload credentials for the IPA serve a different purpose. Keep the P-256 PKCS#8 private key on the server. The verifier accepts the original `.p8` file text, escaped or flattened PEM lines, or Base64 of the complete file. Readiness parses the key before checkout. Only Apple can confirm its authorization for this app.
- GOOGLE_PLAY_PACKAGE_NAME — com.nasrinai.movo.
- GOOGLE_PLAY_SERVICE_ACCOUNT_JSON — service-account JSON with Google Play Developer API access to read and acknowledge subscriptions.

## Database migration

Apply supabase/migrations/*_movo_store_entitlements.sql to the intended Supabase project only after reviewing the migration and taking a backup. This repository change does not apply it to production automatically.

## Restore and account linking

- In the native apps, open **Plan & Usage → View plans** to compare store quotes and choose a billing period. The summary itself never opens checkout or submits receipts.
- Restore is user-initiated and calls the native store restore API.
- Every recovered purchase is sent to the server for verification.
- Current purchases are linked to a deterministic UUID-shaped MOVO account token, not an email address.
- A store purchase already linked to another MOVO account cannot be silently reassigned.
- Expired, revoked, paused, on-hold, and pending purchases must not unlock a paid tier.
- A Google purchase is acknowledged only after server verification and entitlement persistence.
- Apple and Google purchases are tied to the signed-in MOVO account. Users can access an already verified entitlement on another device by signing in to the same MOVO account.

### When TestFlight shows Free after store confirmation

[TestFlight uses Apple's sandbox](https://developer.apple.com/documentation/storekit/testing-in-app-purchases-with-sandbox). Apple simulates payment without charging the tester. An active, verified sandbox transaction should still unlock its plan until the sandbox expiration date.

1. Stay on the same MOVO and App Store accounts. Choose **Restore purchases**. Check that Plan & Usage shows the expected tier and that its features work after relaunch. Avoid starting a second checkout to resolve a pending verification.
2. For HTTP 503 on `/api/purchases/verify`, check the server's `[movo-iap]` diagnostic. The app receives only `verification_unavailable`. Keep receipts, authentication headers, key contents, IDs and raw provider messages out of support reports.
3. For `apple_signing_key_invalid` or `apple_server_api_not_configured`, check the server configuration above. For `apple_api_auth`, confirm the active In-App Purchase key, issuer and app belong to the same developer account. For `apple_api_not_found`, check that the signed environment matches the store server. For `apple_api_rate_limited` or `apple_api_unavailable`, respect the retry interval and check Apple service availability. Database or lease errors require a separate server investigation.
4. After a correction, retry Restore. Verify that a current sandbox plan unlocks access, expires or revokes correctly, and never earns production rewards. Keep ownership checks and both Apple signature checks in place.

## Manual store-console and device tasks

- [ ] Confirm the four Apple product IDs and their subscription groups on the existing MOVO app in App Store Connect.
- [ ] Verify the owner-reported Google Play catalog in the target track, territory and Play-installed build, including base-plan availability and local prices.
- [ ] Set actual prices, billing periods, territories, tax, grace-period and account-hold policies.
- [ ] Enable the In-App Purchase capability for the iOS target.
- [ ] Configure an App Store Server API key and App Store Server Notifications V2 URL.
- [ ] Configure Google Play Developer API service-account access and Real-time Developer Notifications Pub/Sub.
- [ ] Add the Vercel secrets listed above.
- [ ] Apply the Supabase migration to the correct project.
- [ ] Test sandbox purchases, renewals, grace period, billing retry, cancellation, expiration, refunds/revocations, account switching, restore, and cross-device sign-in on real devices.
- [ ] Confirm store product metadata and localized price strings appear in the purchase UI.
- [ ] Verify the in-app support and subscription management links on signed devices and confirm the live links in each store listing.

## Important

Each store has its own checkout readiness check. Release acceptance for a store requires its console catalog and credentials, the target entitlement schema, notifications, and installed-device purchase and restore evidence. The web app can read an existing account entitlement. Checkout uses the native store. See the [current public configuration and deployment evidence](../compliance/2026-12-08-release-readiness.md#billing-evidence).

## Server notification environment and endpoints

- Apple App Store Server Notifications V2 URL: https://movo.nasrinai.com/api/purchases/apple-notifications
- Google Play RTDN Pub/Sub push URL: https://movo.nasrinai.com/api/purchases/google-notifications
- GOOGLE_PLAY_RTDN_AUDIENCE — exact HTTPS audience configured on the Pub/Sub push subscription.
- GOOGLE_PLAY_RTDN_SERVICE_ACCOUNT_EMAIL — exact verified service-account email used for Pub/Sub OIDC push authentication.

Apple notifications are verified as signed JWS payloads. Google RTDN push requests are verified using Google's OIDC token and configured audience before the purchase token is queried against the Play Developer API.

## Release gate (6 November 2026)
`MOVO_STORE_BILLING_ENABLED` defaults to disabled. The app checks `/api/purchases/config?platform=google` or `?platform=apple` before opening native checkout. The unqualified request checks both stores. For a new rollout, verify the entitlement schema first and obtain signed purchase, restore, refund, revocation and renewal evidence for the relevant store. `MOVO_STORE_TEST_USER_IDS` is legacy. Genuine verified test transactions use service-owned, account-bound admission.

Before enabling checkout, test the fresh Apple Server API transaction status lookup, webhook retries and delayed delivery, and obtain native-language review of the new release copy. The restored implementation is not a certification of store approval.

## Hardened billing deployment (2026-11-09)

Apply `20261109160000_iap_integrity.sql` before deploying these handlers. Keep billing disabled during this coordinated rollout: the migration disables the legacy write RPC. Configure `GOOGLE_PLAY_RTDN_SUBSCRIPTION` (full Pub/Sub resource), `MOVO_IAP_TOKEN_ENCRYPTION_KEY` (64 random hex characters), and `CRON_SECRET` (at least 32 random characters). None are client-side variables. Retain the encryption key until all old acknowledgment jobs have completed; rotate via a controlled decrypt/re-encrypt procedure. The cron runs every 10 minutes; monitor its 503 responses and oldest outstanding job age, alerting well before Google's acknowledgment deadline.

Historical production-only restriction, superseded by the owner-requested 2026-11-22 tester policy: genuine Apple Sandbox and Google license-test evidence can grant account-bound tester access after the coordinated verifier/migration rollout. Forged receipts and client-declared test flags remain rejected; sandbox evidence cannot become production revenue.

Current lifecycle: canceling Google renewal retains access through the verified current expiry; expiration, pause/on-hold and revocation do not unlock a paid tier. Sandbox renewal periods can be accelerated by the stores. Manual grants, trials, and other independent valid purchases remain independent sources of access; refunding one receipt revokes that receipt.

Subscriptions only: MOVO has no one-time-product catalog. An unrecognized positive subscription notification returns a retryable response until client verification establishes ownership. Authenticated revocations are recorded even before ownership is established. Monitor unknown-owner failures and provider dead-letter queues. The server checks Apple's app account UUID and Google's actual `obfuscatedExternalAccountId` field against MOVO's existing deterministic per-user UUID mapping. Changing that mapping would orphan existing receipts.

The encrypted acknowledgment outbox is committed with entitlements. Retries never downgrade a newer revocation to pending. Public error responses and logs exclude raw SDK error messages, tokens, and stack traces. Event IDs and revocation tombstones must not be pruned while receipts remain replayable.


## Verified tester subscriptions (2026-11-22)

The owner requests subscription access for testers in both stores. For a new environment, deploy the verified Sandbox receipt/notification handlers together with `20261122055847_verified_store_tester_subscriptions.sql`. The current production rollout is recorded below; do not replay an already recorded migration. This targeted billing migration preserves the existing tables, client grants, account binding, lease fencing, environment separation, revocation tombstones and paid-referral rules. It does not require or authorize the three held #274 financial-erasure/retention migrations.

After successful server verification and atomic commit, MOVO automatically records the owner as a tester in its existing service-owned table. No manual MOVO tester allowlist entry is needed. That row alone grants no access: a current, unexpired store entitlement is still required. Clients cannot self-enroll, choose `sandbox`, replace the trusted store environment or move a receipt to another account. Existing administrator-admitted testers remain compatible. Sandbox entitlements remain `sandbox`, always have `paid_verified=false`, and earn no paid-referral credits.

1. **Apple:** configure the four subscription products and Sandbox notification URL in App Store Connect, and use TestFlight or a properly configured Sandbox tester on a store-signed build. Apple TestFlight purchases are Sandbox purchases. MOVO verifies the signed evidence and looks up current state against Apple's Sandbox server; app identity, certificate trust and account-token checks remain mandatory.
2. **Google:** configure the account under Play Console **License testing**, make the build available through an appropriate testing track, and install using that Google account. Track membership alone does not make purchases free. Use the store-provided test payment methods; MOVO trusts Google's `testPurchase` classification, not a client flag.
3. Sign into the intended MOVO account **before purchasing**, then choose Pro or Pro+. Existing unbound receipts cannot be silently claimed; create a fresh test purchase under the correct account rather than bypassing ownership validation.
4. Sign into the same MOVO account on the second device, including across iOS/Android. The server-owned entitlement follows the MOVO account; do not purchase a second subscription solely to restore access. Restore purchases on the original store if the initial verification was interrupted.
5. Exercise renewal, expiration, cancellation, refund/revocation and restore. Store sandbox periods may be much shorter than real monthly/annual periods. Independent valid trial/manual/production grants may still provide access after one test term ends; those are not extended by test admission.

Apple signed notifications retain the verified transaction environment. Unclaimed Sandbox events cannot create production revocation tombstones; a signed-in purchase/restore first establishes ownership. Known test renewals and refunds update the same account's test entitlement. Google test acknowledgements still occur only after verification and persistence, with encrypted retry jobs.

Required live acceptance includes a verified deployment, valid store-server credentials, the targeted schema, store products, tester enrollment, webhook delivery, and installed-device purchases and second-device checks. Keep credentials in approved server-only configuration. The [December 8 readiness snapshot](../compliance/2026-12-08-release-readiness.md#billing-evidence) records the public status and the release evidence still missing.


The November 22 production rollout recorded the targeted tester migration as `20261122064410` (source `20261122055847`), with the exact function, service-only access and tester RLS verified after owner approval. The public API returned HTTP 402 at that time.
