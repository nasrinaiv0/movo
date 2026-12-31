# One checkout from Plan & Usage and recovery for TestFlight subscriptions

31 December 2026 · Codex · [Branch](https://github.com/nasrinaiv0/movo/tree/fix/plan-usage-testflight-20261231) · [Starting main](https://github.com/nasrinaiv0/movo/commit/b54bf7278d263afcd888bce14080b68448863051)

## Request and findings

Remove the Gold and Platinum monthly and annual Subscribe cards from Plan & Usage. Keep View plans. The owner also reported a failed verification and missing access after a TestFlight purchase.

Apple simulates [TestFlight purchases in the sandbox](https://developer.apple.com/documentation/storekit/testing-in-app-purchases-with-sandbox). No debit is expected. A valid, active sandbox subscription should still give that MOVO account the selected features.

Read-only aggregate production logs during the report showed 11 HTTP 503 responses from the verification route. There were 11 rate checks, 11 successful lease acquisitions and 11 releases, with no entitlement commit call in the interval. This places the failure before persistence. The old log collapsed server failures into one code, so the exact provider error remains unconfirmed. The existing database already admits verified sandbox testers.

With an ephemeral key and the installed Apple SDK, escaped PEM lines could pass the old presence check and then fail JWT signing before any network request. Separate tests reproduced a second problem. A Free response started on app resume could replace a later Gold result, and the sheet could display an older plan than the app used for access.

## Implementation and security

- `src/screens/Settings.js`, `src/App.css` and `src/components/Plans.css` remove native inline checkout and its product query. Plan & Usage uses the app's verified account status. View plans opens the comparison and store checkout. Restore, Manage, renewal information, support and legal links remain accessible.
- `src/components/PlanOffer.js`, `src/lib/usePlanEntitlement.js`, `src/lib/nativePurchases.js` and the billing translation catalogs require a fresh plan read after checkout. A missing or stale result offers Restore in place of another checkout. Network failures leave the receipt unfinished. Only an identical, already finished signed receipt is deduplicated within a sync. Changed receipts are checked again.
- `api/lib/appleIapKey.js`, `billingReadiness.js` and `purchaseVerification.js` share P-256 key validation. One bounded retry applies only to a transient read from Apple. `iapSecurity.js` logs a fixed diagnostic code without provider messages, identifiers or tokens. The public 503 response stays generic. See the [billing runbook](../../commercial/STORE_BILLING_SETUP.md#when-testflight-shows-free-after-store-confirmation).
- Store pricing, introductory offer eligibility, account binding, Apple signature checks, server lookup, Google acknowledgement, transaction fencing and expiry rules remain in force. No manual grants, schema, RLS, dependency, production configuration or signing changes. No real receipts or credentials were used in tests.

## Validation

Regression tests cover the summary, current plan, restored features, account changes, delayed reads, malformed responses, revocations, Apple API errors, key formats and privacy. `src/lib/applePurchaseServer.test.js` runs Apple's real server client and local signing with fictional trust, transport and database boundaries. It exercises an unauthorized Apple response followed by a successful restore of the same signed fixture.

An isolated browser harness exercised 16 checkout and recovery paths using the app components with fictional native bridges and blocked external requests. WebKit and Chromium covered monthly and annual offers, Gold and Platinum, light and dark themes, phone and tablet sizes from 320 × 568 to 768 × 1024. Four more cases closed the paywall after an outage, reopened Plan & Usage, restored the same purchase and confirmed access with one checkout. Reviewed the rendered summary, checkout, restore and active plan. These are browser simulations.

The first full run caught both new stale-summary assertions before the change to the shared status was in place. After that change, the Node 26 production build passed typecheck, 20 prebuild checks, all 3,574 tests in 421 suites, compilation and offline packaging. The 18 owner API tests, 85 release checks, Apple signature rejection smoke test, store metadata lint and eight production web layout and policy checks passed. Each of the 11 generated translations adds only the Restore instruction.

The unsigned App Store web asset build also passed, including third-party notices, 165 offline resources and the asset rights check. This checks the files the app packages. It does not sign an IPA.

## Release checks and rollback

Follow the PR for checks on the pushed commit and independent review. After authorization, deploy the server before distributing updated mobile builds. Check Apple readiness, then restore an active purchase on the same MOVO and App Store accounts in TestFlight. Verify the selected tier, a paid feature, relaunch, expiry and revocation. Repeat on a Play license-test device. If verification still fails, inspect the new server diagnostic and confirm the correct In-App Purchase key and issuer with the owner. No live store purchase, deployment, submission or signed-device test is claimed here.

Revert the code and catalog changes through a reviewed PR and replace affected builds if needed. Preserve original receipts, account bindings, verified entitlement history and revocation records. No data rollback is required.
