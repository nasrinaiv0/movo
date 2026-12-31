# Apple subscription disclosures and checkout quote verification

31 December 2026 · Codex · `fix/apple-subscription-disclosures-20261231` · baseline main `b54bf7278d263afcd888bce14080b68448863051`.

Apple’s [live listing check](https://github.com/nasrinaiv0/movo/actions/runs/52856612728) reported Standard EULA, one `en-US` localization, no missing description links, and iOS 1.0 in REJECTED state. The [latest build check](https://github.com/nasrinaiv0/movo/actions/runs/52856608462) reported build 1.0.49 VALID, APP_STORE_ELIGIBLE and IN_BETA_TESTING; it did not attach a build or submit it for review. The owner requested an audit against Apple’s subscription disclosure requirements, not a new custom license or release gate.

## Changes

- Keep MOVO service terms and privacy separate from Apple’s [standard EULA](https://www.apple.com/legal/internet-services/itunes/dev/stdeula/). The iOS registration/login, setup agreement, Settings and legal page, paid plan and Plan & Usage surfaces expose the Apple link via the native browser, without accepting terms, altering account state or changing the user's records. Plan & Usage keeps its service/privacy links even when the store bridge is unavailable, and displays concise benefits before checkout.
- StoreKit catalog quotes need their real localized price, amount, currency and recurring period. Recheck both ordinary and trial iOS offers before opening checkout; a changed price, period or trial eligibility returns the existing refresh signal instead of proceeding with the stale quote. The Gold Monthly V2 product identifier, restore path, Google offer-token behavior and server purchase verification are unchanged.
- Regression tests cover the missing links, iOS settings, legal disclosure without billing, plan benefits, missing/wrong billing period, and changed paid quotes. Public terms and privacy endpoints returned HTTP 200 without sign-in. Apple Standard EULA opens publicly. No billing interaction with a real store, signed binary or production data was performed.

## Release and rollback

No store settings, credentials, purchases, account state, public submission or production deployment changed. Signed-device legal URL taps, fresh StoreKit catalog, purchase/cancel/restore/Manage on a test account, and App Review outcome remain separate acceptance checks. Revert this PR through the usual reviewed process if needed; no migration or external changes need undoing.

## Local verification

Regression cases failed first for missing Apple links and changed/invalid paid quotes. The full Jest run completed with 3,553 passing and one failure in `SocialLinks.test.js`: its intentionally minimal platform mock did not supply the newly consumed `nativePlatform` helper. Updated that mock to represent a web platform and reran all four SocialLinks tests successfully. The final affected-suite run is recorded below. TypeScript and the optimized App Store asset build passed. A 320-pixel Chromium rendering using a mocked iOS platform on the web registration screen showed the EULA, service terms and privacy controls with no horizontal overflow; this is layout evidence, not physical iOS validation. A first attempt to boot the complete app as a mocked native container correctly stopped at the native vault boundary; no real vault, account, or native StoreKit was accessed. No full clean rerun is claimed until exact-head CI completes.

Final affected-suite verification: 155/155 tests across 11 suites, including the repaired policy fixture; 12/12 store-compliance tests. Metadata lint is structural only, not store approval. Typecheck and App Store asset compilation succeeded. Full exact-head CI remains required; do not use this as signed-device or public review evidence.
