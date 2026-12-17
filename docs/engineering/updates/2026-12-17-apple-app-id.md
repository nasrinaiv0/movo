# Consistent App Store identity checks

Codex · 2026-12-17 · base 16a957e6

The iPhone download handler recognized quoted and id-prefixed App Store numbers while billing readiness and signed transaction verification used JavaScript numeric coercion. A legitimate formatted ID could fail, and exponential or hexadecimal input could select an unintended number. The public production response only establishes that Apple billing was disabled. Private configuration needs verification through the MFA owner billing panel.

api/lib/appleAppId.js now parses decimal IDs with optional matching quotes, whitespace and an id prefix. api/download.js retains its store-link minimum. api/lib/billingReadiness.js and api/lib/purchaseVerification.js use the same positive safe number. The IAP integrity workflow watches the shared parser. No provider, bundle ID, credentials, checkout flags or signature checks changed.

Four new regressions initially failed. All 70 focused checkout, purchase verification, referral and owner tests passed after the change. The real Apple verifier rejected invalid signatures in the existing smoke check. Independent review, a valid live configuration and an actual sandbox or TestFlight transaction are outstanding. Revert this change as a unit to restore the previous parsing behavior.
