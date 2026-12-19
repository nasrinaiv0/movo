# MOVO Apple SDK integration — implementation and release log
Date: 2026-11-09
Repository: `nasrinaiv0/movo` · Branch: `feat/apple-sdk-foundations-20261109`
Scope: iOS Capacitor 8, Swift, React, Supabase/Vercel. No production deployment or database migration performed by this change.

## Status by Apple framework

| Framework | Current status | Code / dependency | Remaining work |
|---|---|---|---|
| LocalAuthentication (Face ID / Touch ID) | Already implemented and retained | `ios/App/App/MovoNativePlugin.swift`, `src/lib/appLock.js` | Device test: opt-in, cancel, biometric reset, passcode fallback, background re-lock |
| App Intents / Siri | Nine foreground actions on iOS 16+, three structured Siri tools for the iOS 27.3 developer preview | `ios/App/App/MOVOAppIntents.swift`, `ios/App/App/MovoNativePlugin.swift`, `src/lib/useShortcutInbox.js`, `src/lib/shortcutDraft.js` | Verify Shortcuts discovery, device authentication, MOVO App Lock, cancellation and explicit Save on hardware |
| Keychain Services | One device-only vault (from #227): allowlisted `movo-autolog-key` and Supabase `sb-*-auth-token` entries | `ios/App/App/MovoNativePlugin.swift`, `src/lib/nativeAutomationKey.js`, `src/lib/nativeSecureAuthStorage.js` | #248's separate `automationKey` bridge was folded into #227's vault at merge (2026-11-09) so the plugin defines each method once |
| Sign in with Apple | Existing Supabase OAuth code, not verified end-to-end | `src/lib/financeRepository.js`, `src/lib/native.js` | Configure Apple provider in Supabase, Apple Developer Services ID/Key, native callback; verify session restores and cloud RLS |
| StoreKit / StoreKit 2 via Capgo Native Purchases | Existing purchase/restore flow, server-side Apple signed-data verifier | `src/lib/nativePurchases.js`, `api/lib/purchaseVerification.js`, `api/purchases/*.js` | Apple Store product setup, root certs, signing API credentials, entitlement schema, sandbox/production purchase tests. Billing MUST remain disabled |
| PassKit / Wallet | Not integrated; MOVO's membership cards are internal representations | None | Only offer Apple Wallet passes if issuer authorization, Apple pass signing certificate, supported pass fields and user consent are in place. No bank-card export |
| WidgetKit / Live Activities | Not integrated | None | Requires separately signed Widget extension, app group, privacy-safe summary model, optional ActivityKit attributes, consent, device tests |
| BackgroundTasks | Not integrated | None | Requires BGTaskScheduler identifiers/Info.plist registration, offline queue and conflict-safe sync, OS-scheduled tests. Cannot guarantee run intervals |

## Siri and Shortcuts reviews

Install the iOS app, open Shortcuts and choose MOVO under Apps. The nine actions and their inputs are listed in [secure phone automation](secure-phone-automation.md#review-without-a-device-key-on-ios-16). Existing Shortcuts keep the expense intent name and its original parameters.

App Intents require local device authentication and foreground execution. iOS 26 and later use `supportedModes`. The app keeps one request for up to two minutes. The Capacitor event carries no payload. The React listener drains the inbox on launch, resume or a new request when the workspace is ready. App Lock, authentication, plan, active account and duplicate checks still apply. Changing owners discards pending input. The review opens an isolated editable form. Only tapping Save writes a record. MOVO never initiates a payment.

### Private voice handoff

Ask MOVO on this device passes a single question for an in-app answer. Open a MOVO financial tool exposes six destinations in Shortcuts, Siri and system search where supported. No finance record is indexed. The account route opens a chooser. The user must select and unlock an identity. Intent phrases depend on the installed language and OS. Menu → Voice companion accepts direct questions or typed input if Siri or local speech is unavailable.

iOS uses SFSpeechRecognizer only with on-device support and a 30-second stop. Android 12+ uses the on-device recognizer. Web browsers must support local processing. Speech starts on an explicit tap, text is available without a microphone and spoken responses start muted. The local room never invokes a hosted model. Its optional ten-turn history clears on dismissal, background or loss of scope. The separate online conversation retains its own consent and reporting flow.

Validate all nine actions, permission refusal, interruption, action button assignment, Spotlight availability and dictation using physical devices in supported languages. An in-app localized phrase does not guarantee Siri supports that language.

### Siri AI Developer Preview on iOS 27.3

Both build configurations set `MOVO_SIRI_TOOLS` for the iOS 27.3 SDK on devices and simulators. Runtime availability on each `ToolIntent` extension keeps the underlying App Intents usable from iOS 16. The [AppIntent tool macro](https://developer.apple.com/documentation/appintents/appintent(_:)) adds this protocol conformance. Separate availability on the extensions preserves the existing intent types. Only explicit expense, income and transfer reviews participate. Free-form speech, raw messages, Apple Pay triggers, setup and account data stay outside the tool set.

[Apple's developer preview](https://developer.apple.com/documentation/appintents/siri-ai-developer-preview) requires an eligible device on iOS or iPadOS 27.3 or later, a supported region, Apple Intelligence, and a development build or internal TestFlight distribution. Apple excludes external TestFlight and App Store distribution from the preview. Standard Shortcuts remain available. Recheck preview SDK compatibility before extending the build condition to a later SDK.

Before release, use an authorized internal build to check cold and foreground invocation, device authentication, simultaneous requests, expiry, background lock, account changes and plan expiry. Confirm one saved record after review, no record after cancellation, and unchanged availability on older supported systems. CI on earlier SDKs cannot validate 27.3 tool discovery.

### Security constraints

- Treat all Shortcut data as untrusted. Keep financial fields and authorization keys out of URLs. Use the one-shot bridge for foreground reviews.
- Keychain uses `kSecAttrAccessibleWhenUnlockedThisDeviceOnly`, allowlisted key names and the device's own Keychain; secret values never appear in Vercel env templates.
- Keychain is not a defense against malicious JavaScript running inside MOVO's WebView. Maintain Content Security Policy, dependency review, RLS and backend authorization.
- No code in this PR migrates finance records, alters cloud/local reconciliation, enables subscriptions, or bypasses plan restrictions.
- Native Apple OAuth and StoreKit events must be authenticated/verified server side; purchase UI alone is not proof of entitlement.
- Do not use Apple Pay/Wallet as a source of bank transactions. Apple's payment APIs don't provide unrestricted transaction history.
- Private purchase keys stay server-side, never `REACT_APP_*`. Keep `MOVO_STORE_BILLING_ENABLED=false` until integration verification.

## Vercel variables registered as placeholders

Existing `.env.example` was expanded with the **actual names read by backend code**:
`APPLE_ROOT_CERTS_BASE64`, `APPLE_APP_ID`, `APPLE_IAP_SIGNING_KEY`, `APPLE_IAP_KEY_ID`, `APPLE_IAP_ISSUER_ID`,
`GOOGLE_PLAY_SERVICE_ACCOUNT_JSON`, `GOOGLE_PLAY_PACKAGE_NAME`,
`GOOGLE_PLAY_RTDN_AUDIENCE`, `GOOGLE_PLAY_RTDN_SERVICE_ACCOUNT_EMAIL`.
These are **store purchase verification credentials**, not Apple/Google OAuth credentials. The OAuth provider credentials belong in Supabase Authentication providers. No private values were committed.

## Manual requirements before release

- Apple Developer: verify Bundle ID `com.nasrinai.movo`, Apple Sign In capability, developer team and signing profiles.
- Supabase: configure Apple OAuth provider, allowed redirect URLs, verify `movo://auth-callback` on device and web sessions on `https://movo.nasrinai.com`. Do not put OAuth client secret in `REACT_APP_*`.
- App Store Connect: create subscription IDs matching `src/lib/store-products.json`, fill Apple API settings in Vercel, test refunds, expiration, renewal and restore on real devices.
- Repair missing plan entitlement schema after comparing checked-in migrations (production logs show absent `movo_plan_grants`); no production migration was run.
- For Widgets/Wallet/BackgroundTasks: approve feature-specific designs and iOS targets/capabilities, then separately implement and test. These are **not shipped or claimed complete** here.
- Never overwrite local device records because a cloud sync failed; test user sign-out/sign-in and stale responses.

## Quality gates and evidence

- **Verified 2026-11-09 in Vercel Sandbox** `sbx_fNllYdfj7EbtDLZP4hxIGN9aPzDe`: `npm run typecheck` PASS, `CI=true npm test -- --watchAll=false --runInBand` PASS, `npm run build` PASS (all exit code 0). These tests cover web/JS behavior only, not Swift compilation or real user login.
- Native iOS compilation, Siri phrase extraction, permissions, real StoreKit and OAuth: require Xcode/macOS, Apple signing and physical-device/TestFlight tests. A Linux Vercel Sandbox cannot validate these.
- GitHub commit status for the PR head reports **Vercel – movo: failure** with a deployment-blocked account guidance URL, not a successful hosted preview. This is distinct from the passing isolated Vercel Sandbox checks. Investigate the deployment authorization/block before a release.
- No PR merge or production release until all required checks are green.
- Rollback: revert the feature branch commits; no schema or data changes are needed. Revert the App Intents and Capacitor bridge changes together because the plugin consumes the native inbox.

## Change log

- Added `MOVOAppIntents.swift` and linked it into the app Xcode target.
- Mapped `siri_shortcut` deep-link source to a clearly labelled review prompt.
- Added unit tests for Siri expense URLs and untrusted-key behavior.
- Keychain: uses the #227 vault (automation key and auth tokens); #248's duplicate wrappers were removed when the two PRs were combined.
- Updated the example env list and Vercel placeholder registry for verified Apple/Google store verification names.
- Inherited the separate auth/cloud-load deduplication fix from `fix/web-auth-session-cloud-load-20261109`. Its production behavior still requires a signed-in end-to-end test.
