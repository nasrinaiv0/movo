# Gold introductory subscription through the native stores

Codex · 2026-12-17 · base 16a957e6 · fix/native-gold-trial

## Change

A new account used to receive a complimentary Gold month when it dismissed the plans screen or called the trial endpoint. Google Play promotions were discarded by the catalog. The new flow requires an explicit subscription action, store confirmation and existing server verification. The web panel directs customers to the apps. Signing in can submit a referral that the person entered. It cannot start a subscription.

The Plans and Settings screens use the same live offer. Only an eligible zero-price, one-month introductory period on Gold qualifies. The price and automatic renewal notice appear alongside checkout. Play uses the exact promotional offer token and base plan. StoreKit applies its own eligible introductory offer. A changed or missing trial quote stops checkout for a refresh. Restore, server-side acknowledgement, StoreKit finish and paid-referral verification remain on their existing paths. Cached amounts cannot start a trial. The store account determines eligibility. A previous complimentary month is distinct from store purchase history.

## Configuration and rollout

1. In App Store Connect confirm a one-month free introductory offer on each intended Gold subscription and territory. Keep the existing subscription group, bundle and identifiers. Ensure Apple verification readiness is enabled before rollout.
2. In Play Console confirm a store-managed new subscriber offer on com.nasrinai.movo.pro.monthly (base plan monthly) and com.nasrinai.movo.pro.annual (base plan gold-annual) where intended. Configure a single free month followed directly by the recurring price. Avoid multiple eligible trial offers or additional promotional phases. The current bridge exposes the leading phase and recurring price. Platinum remains unchanged.
3. Review and apply the forward database migration in a coordinated release. It revokes direct execution of claim_movo_trial(text) for clients. The legacy POST endpoint returns 410. Existing grants retain their recorded expiry. Coordinate older app versions and remove any remaining promises of automatic complimentary access before rollout.
4. Verify eligible and returning accounts on physical iOS and Android devices with the Apple sandbox and Play license tests. Check monthly and annual renewal terms, cancellation before approval, changed accounts, interrupted purchase recovery, restore, first paid renewal, expiry, refund and referral qualification. Keep test purchases isolated. No store configuration, migration, deployment or real purchase was performed in this change.

## Validation and rollback

Five new regressions failed against the old behavior. The focused suite passed 147 tests across 10 suites. A disposable network-isolated PostgreSQL 17.11 replay of all migrations passed the restricted RPC inventory, self-grant denial, existing trial expiry and tenant checks. Local Chromium renders with fictional prices covered 320 px monthly and 390 px annual and web. The first render showed renewal terms below the fold. Rechecked both trial layouts with the renewal price and cancellation notice immediately above the button. Native store and hosted verification remain required.

Before deployment, revert this change as a unit if needed. After rollout, withdraw the introductory offers and keep verification and entitlement reconciliation enabled. Preserve subscribers and outstanding trials. Do not reopen the legacy grant path without an explicit product decision and a reviewed forward migration.

## PR #473 follow-up

Codex · 2026-12-17. The optimized Node 26 build passed 2,401 tests across 331 suites and packaged the offline shell. The Apple cryptographic rejection smoke passed. On implementation commit 9a6bc8c4, [IAP integrity](https://github.com/nasrinaiv0/movo/actions/runs/49942762883), [PostgreSQL 17.11 and 18](https://github.com/nasrinaiv0/movo/actions/runs/49942762831), referral security and all five visual checks passed.

The web smoke still used a retired preferences key and skipped first-run navigation. Reproduced its missing-sheet timeout. Updated scripts/ui-qa/plan-access.cjs to use disposable browser contexts, open the plans from the welcome screen, select Gold, dismiss the sheet and finish the local fictional guest setup. It checks for unexpected purchase POSTs, sign-in visibility and layout. With the optimized local build at 127.0.0.1 port 4174, all six Chromium cases at 320, 390 and 430 pixels in light and dark themes passed. Inspected screenshots. No purchase POST occurred.

At the time of this change the production public configuration reported Google enabled and Apple disabled. It does not report private configuration details or per-customer offer eligibility. New-head CI, independent review and the rollout requirements above remain open. Reverting this follow-up affects only the test and its documentation.
