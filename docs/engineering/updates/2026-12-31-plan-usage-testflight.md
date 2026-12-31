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
- Store pricing, introductory offer eligibility, account binding, Apple signature checks, server lookup, Google acknowledgement, transaction fencing and expiry rules remain in force. No manual grants, schema, RLS, runtime dependency, production configuration or signing changes. No real receipts or credentials were used in tests.

## Validation

Regression tests cover the summary, current plan, restored features, account changes, delayed reads, malformed responses, revocations, Apple API errors, key formats and privacy. `src/lib/applePurchaseServer.test.js` runs Apple's real server client and local signing with fictional trust, transport and database boundaries. It exercises an unauthorized Apple response followed by a successful restore of the same signed fixture.

An isolated browser harness exercised 16 checkout and recovery paths using the app components with fictional native bridges and blocked external requests. WebKit and Chromium covered monthly and annual offers, Gold and Platinum, light and dark themes, phone and tablet sizes from 320 × 568 to 768 × 1024. Four more cases closed the paywall after an outage, reopened Plan & Usage, restored the same purchase and confirmed access with one checkout. Reviewed the rendered summary, checkout, restore and active plan. These are browser simulations.

The first full run caught both new stale-summary assertions before the change to the shared status was in place. After that change, the Node 26 production build passed typecheck, 20 prebuild checks, all 3,574 tests in 421 suites, compilation and offline packaging. The 18 owner API tests, 85 release checks, Apple signature rejection smoke test, store metadata lint and eight production web layout and policy checks passed. Each of the 11 generated translations adds only the Restore instruction.

The unsigned App Store web asset build also passed, including third-party notices, 165 offline resources and the asset rights check. This checks the files the app packages. It does not sign an IPA.

## 31 December follow-up on [PR #551](https://github.com/nasrinaiv0/movo/pull/551)

Codex investigated the [failed Phase 1 audit](https://github.com/nasrinaiv0/movo/actions/runs/52902507949/job/163780407921) on [ea7d11a](https://github.com/nasrinaiv0/movo/commit/ea7d11aca5319057d6bd59edb66e8dcf77181c64). The production audit passed. The GitHub report counted 31 development entries including dependents. A local npm audit reported a different dependent count, with the same 14 upstream advisory and version range pairs. The [IAP database and replay checks](https://github.com/nasrinaiv0/movo/actions/runs/52902507995) passed on that first commit. Vercel's [ignored build step](https://vercel.com/nasrinai-inc/movo/3umpZrZmu9GaGrH1RFtgXzkLH6Uj) canceled its preview.

Updated the existing `package.json` development overrides and `package-lock.json` to Glob 15.0.14, ws 7.5.16 and 8.23.4, and js-yaml 3.15.3 and 4.3.3 within its consumers' existing ranges. Glob now brings path-scurry 4.1.8 and drops two obsolete indirect dependencies. Adjusted only the expected version and comments in `scripts/security/glob-legacy-compat.cjs` and `scripts/security/install-glob-compat.cjs`. All eight upstream consumer hashes and the zero-advisory gate remain unchanged.

Compared every lock entry to the first commit. All nine changed paths are development-only. A fresh Node 26 / npm 11.19.1 install passed both audits with zero findings. No runtime dependencies, account data, billing logic, permissions or deployment settings changed in this follow-up. If a tooling regression appears, revert the overrides, lockfile and version guards together in review and keep distribution blocked until a clean replacement passes.

After that clean install, 23 compatibility and build-tool tests, three development server and live reload tests, 85 release checks, 18 owner API tests, the Apple rejection smoke test and store metadata lint passed. The production build completed typechecking, all 3,574 tests in 421 suites, compilation and offline packaging again.

## Plan & Usage and wallet artwork

31 December 2026 · Codex · The owner requested a clearer plan summary, a replacement for the sliders beside Manage subscription and wallets without square fills. Keep the updated fireworks.

- `src/screens/Settings.js` and `PlanUsage.css` show a membership card with an engraved line pattern and tier colors shared with `src/components/Plans.css`. The card reads the verified plan, date and storage mode. Counts use the active locale and stack for long values or large text. Keep View plans, Restore purchases, store management, subscription terms, privacy and support reachable on compact screens.
- `src/components/SubscriptionLinks.js` uses the shared card icon for Manage subscription and a separate link or expand indicator. Store navigation and the checkout controls on the comparison sheet are unchanged. The summary cannot start a purchase through Manage.
- `src/App.css`, the icon picker, badge, cloud notice, launch and sign-in styles, streak rewards and the app icon helpers use transparent wallets without wrapper tiles. Both fireworks and plain choices remain available. The user-supplied originals stay intact.
- `scripts/app-icons/launcher-icons.py` builds transparent PNGs for web, Android, Wear, Play and the ten iOS Dark variants. Android adaptive icons separate the wallet and fireworks. The plain background layer is clear. Updated `generate-branding.py`, the reviewed manifest and icon tests along with the generated assets. [Apple's dark appearance](https://developer.apple.com/documentation/xcode/configuring-your-app-icon) lets the system supply its background. Preserve the opaque Any appearance in each iOS catalog and the Apple store and watch artwork. `scripts/check-ios-release-readiness.cjs` checks both the required RGB default and the distinct RGBA dark file. Operating systems can apply their own launcher backgrounds and masks.

Checked the plan before and after the change using fictional accounts and inspected the rendered Free, Gold and Platinum screens. Initial tests caught the old tile fills and wrapping of large usage counts. The revised UI passed 32 additional WebKit and Chromium checks covering local and cloud plans, both themes, small phones, landscape, tablets, RTL, large numbers and type up to 200%, increased contrast, keyboard dismissal, both icon choices and store management without checkout. The generator and release tests passed 59 Node and three Python checks, the iOS source contract and store metadata lint. Reviewed 115 pinned resources including all ten opaque defaults and their separate transparent Dark files.

This design update changes no account scope, purchase authority, pricing, environment or stored data. To roll it back separately, revert the styles, components, assets, generator, catalog descriptors, validation and pins together, then rebuild the affected clients. Check light and dark home screens, alternate icons, widget and watch presentation on signed devices before distribution.

The updated production web build passed typechecking, all 3,578 tests in 421 suites, compilation and packaging of 341 offline resources. Repeated all 20 simulated purchase and recovery paths on the revised sheet. Eight additional checks of the compiled support page verified the transparent wallet, store links, support address and policy navigation from 320 to 1,280 pixels in both themes. Both npm audits still report zero findings.

The final unsigned App Store build compiled and passed the asset rights check with 165 offline resources. A combined rerun passed 202 Node release, store and artwork checks, three Python tests, 18 owner API checks in Jest, the Apple rejection smoke test, metadata lint and the iOS source contract. The first combined command used Node directly on the Jest suite, which exited before testing. Repeated the suite using the exact Jest command in Phase 1.

## Close button in the built app

31 December 2026 · Codex · In the full app, WebKit placed the animated Plan & Usage heading above the visible Close button. The heading covered the button's center and intercepted taps, even with reduced motion enabled. The isolated component and Chromium did not reproduce the overlap. Inspecting the hit target showed the heading first. Raising only the Close button in `src/screens/PlanUsage.css` put the button and its existing expanded touch area first without changing the layout.

Added `scripts/ui-qa/plan-usage.cjs` and its command in `scripts/ui-qa/README.md`. It runs the real compiled app with a fictional returning guest, allows only local static reads, checks the store destinations and visits View plans, Annual, Close and Plan & Usage again. Before the CSS fix WebKit timed out while tapping Close at 390 × 844. After rebuilding, normal taps succeeded at 320 × 568 and 390 × 844 on WebKit and Chromium. The unsigned App Store asset checks and all 120 focused tests in eight suites passed.

This follow-up changes only layering and test coverage. It leaves billing, account data, native configuration and the shared sheet behavior untouched. If this causes a layering problem, revert the single scoped style in review and repeat the tap test. The previous PR build passed its [dependency and regression suite](https://github.com/nasrinaiv0/movo/actions/runs/52970527428). Verify CI again on the new head.

Reran 32 component cases with touch checks at the center and 20 pixels out in each direction on the sheet. All passed, including the right-to-left and largest text variants. In the compiled app, eight runs across both browsers and 320, 390, 430 and 768 pixel widths passed the path from Settings through subscription management, comparison, close and reopen. Inspected the phone and tablet renders. These checks use browsers and simulated data.

## Release checks and rollback

Follow the PR for checks on the pushed commit and independent review. After authorization, deploy the server before distributing updated mobile builds. Check Apple readiness, then restore an active purchase on the same MOVO and App Store accounts in TestFlight. Verify the selected tier, a paid feature, relaunch, expiry and revocation. Repeat on a Play license-test device. If verification still fails, inspect the new server diagnostic and confirm the correct In-App Purchase key and issuer with the owner. No live store purchase, deployment, submission or signed-device test is claimed here.

Revert the code and catalog changes through a reviewed PR and replace affected builds if needed. Preserve original receipts, account bindings, verified entitlement history and revocation records. No data rollback is required.
