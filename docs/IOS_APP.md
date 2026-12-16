# MOVO iOS app (Capacitor)

The iOS app packages the **same React code** as the website with [Capacitor](https://capacitorjs.com). The website,
its APIs (`api/`) and Supabase are unchanged by this work; the app calls the production APIs. No Mac or local Xcode
is needed: the native project is generated and synced on Linux, and builds, signing and uploads run in the cloud.

For a downloadable signed IPA or direct TestFlight delivery, follow the [GitHub release guide](app-store/GITHUB_IPA_RELEASE.md).

## Decisions

- **Capacitor, not Expo.** About 95% of the code is reused as is; Expo would mean rewriting every screen and `App.css`.
- **Bundled, never remote.** `capacitor.config.json` has no `server.url`; the built site is shipped inside the app (App Store guideline 4.2 and 2.5.2).
- **Native HTTP** (`CapacitorHttp`). The app's `fetch` goes through iOS's native client, so requests have no browser
  Origin and no CORS preflight. `/api/nasrinai/chat` already accepts requests without an Origin when they carry a
  valid bearer token, and `/api/log` has no origin check, so **no server or env change is needed**.
- **Swift Package Manager**, not CocoaPods, so there is no `pod install` step.
- **iPhone and iPad**, portrait and landscape, iOS 15+, with the paired MOVOWatch companion on watchOS 10+.

## Platform helper (`src/lib/platform.js`)

| Helper | Website | iOS app |
|---|---|---|
| `apiUrl('/api/log')` | `/api/log` (same origin, as before) | `https://movo.nasrinai.com/api/log` |
| `appOrigin()` | `window.location.origin` | `https://movo.nasrinai.com` (used for Shortcut recipes and email links) |

## Native services (phase 2, `src/lib/native.js`)

| Feature | Website | iOS app |
|---|---|---|
| Google / Apple sign-in | Redirect in the page | System browser sheet (`@capacitor/browser`); Supabase returns to `movo://auth-callback?code=…`, which `finishOAuth()` exchanges (PKCE) |
| Records on this device | `localStorage` | Same, plus every `movo.*` / `sb-*` key mirrored to native Preferences and restored before the first render if iOS cleared web storage |
| Alerts | Notification API + `sw.js` | `@capacitor/local-notifications` (`pushGranted()` / `enablePush()` / `showSystemNotification()` pick the right one) |
| App Lock biometrics | WebAuthn platform authenticator | Face ID / Touch ID through LocalAuthentication (`MovoNative.authenticate`) |
| Payment links | `#/log?…` | `movo://log?…` becomes the same `#/log?…` link |

## Liquid Glass chrome (`src/lib/nativeChrome.js`, `ios/App/App/GlassChrome.swift`)

- The web header and dock still render (hidden by `.native-chrome` CSS). `readChrome()` reads their title, back
  button, action buttons, red dots, tabs, active tab and badges from the page; icons are the web icons rendered to PNG
  template images, so both look the same. `MovoNative.setChrome` draws them natively; native taps click the same web
  buttons. **No screen needs to know about the native bars.**
- Top bar: a soft blur that fades out at its lower edge, a glass back button, the title, and a glass capsule with the
  header actions. Home keeps its greeting in the page and sends only its action buttons.
- Dock: a floating glass capsule with an accent selection capsule that slides with an ease-out (no bounce). The selection is a true capsule (radius = half its height), inset 10pt from the dock on every side so it stays concentric with the dock's 31pt corners. The selection is a neutral glass lens (grey fill, bright rim) under the filled accent glyph; badges have a ring. The centre Quick add Plus is drawn as on the web: a contrast-adjusted 27pt accent glyph on transparent 40pt artwork, with no circular fill or selection capsule. The button retains its full native touch target; the wide NasrinAI rail is unchanged.
- While any sheet or dialog is open (`aria-modal="true"`) both bars fade out so they never cover it.
- iOS 26: `UIGlassEffect` (Liquid Glass). iOS 15–18: a system blur material. The window follows MOVO's light/dark
  theme so the status bar, keyboard and pickers match.

## Liquid Glass sheets (`src/lib/nativeSheetGlass.js`, `ios/App/App/SheetGlass.swift`)

Owner, 2026-12-13: sheets in the iOS app sit on Apple's own Liquid Glass. `UIGlassEffect` can only blur native layers, and a sheet's page is drawn inside the web view, so:
- **Capture.** A new sheet is invisible (opacity 0, so focus still moves into it) for at most 180 ms while `captureSheetBackdrop` snapshots the page at screen resolution.
- **Glass.** Once the sheet has slid in, `showSheetGlass` inserts that snapshot, the dim layer and a `UIGlassEffect` panel the size of the sheet under the web view's scroll view, and makes the web view transparent. `html.native-sheet-glass` then hides the page, so only the sheet's own content is drawn on top.

Sheets are modal, so the page behind cannot change while the glass is shown. The glass is tinted with the sheet's own colour (66%) so text keeps its contrast.

The sheet returns to its normal opaque look in these cases:
- the sheet is dragged or closed, or a sheet is opened on top (only the topmost sheet has glass);
- the window width changes;
- Reduce Transparency is on;
- the snapshot fails.

iOS 15–25 get the thick system material plus the sheet colour. The web, Android and tests are unchanged.

## Commands

The installed UI is bundled on the device; server APIs still require an available backend. [Hosting resilience](MOVO_HOSTING_RESILIENCE.md) describes an independent Node host using the same handlers/database. Keeping the owned production hostname preserves old binaries and callbacks. An optional reviewed `REACT_APP_API_ORIGIN` changes React API routing only after rebuilding; it does not remotely update installed binaries, old Shortcuts or public auth/share links.

```sh
npm run typecheck
npm test -- --runInBand
npm run ios:sync      # Node 26: original-only build + credits + artifact audit, then copy into iOS
npm run ios:submission-check # holds public submission until real rights/store/device evidence exists
```

`ios/App/App/public` and the generated `capacitor.config.json` copy are git-ignored; CI regenerates them.

## Native project settings (`ios/App/App/Info.plist`)

- Camera, microphone, photo library and Face ID permission text.
- The App target includes `PrivacyInfo.xcprivacy`. Reason `CA92.1` covers the iPhone app's private UserDefaults flag for a pending Watch quick-log request.
- App Store Connect prompts for an export compliance declaration because `ITSAppUsesNonExemptEncryption` is omitted. Classify the encryption in the archived binary, including the bundled XChaCha20-Poly1305 finance vault, before making a declaration.
- App icon (1024px, opaque) and splash use the MOVO mark.
- Bundle id `com.nasrinai.movo` (owner-confirmed 2026-11-02; it cannot change after the first upload) and display
  name `MOVO`. App Store subtitle: up to 30 characters, still to be chosen.

## Phases

| Phase | Scope | Status |
|---|---|---|
| 1 | Capacitor setup, iOS project (SPM), platform helper, native HTTP, icons, permission text | Done (#139) |
| 2 | Sign-in through the system browser + `movo://auth-callback`, native storage mirror, local notifications, Face ID app lock, `movo://` links, native Liquid Glass top bar and dock, macOS CI compile | Done (#139) |
| 3 | In-app account deletion: Settings → Delete Account → type DELETE → `POST /api/account/delete` (verified token; transactions, then the Auth user via the Admin API; every other table cascades). No migration needed. Legal details still come from the owner | Account deletion done; legal details need the owner |
| 4 | [Manual GitHub IPA](app-store/GITHUB_IPA_RELEASE.md) and optional TestFlight delivery | Requires independent evidence, protected environment, credentials and signed verification |
| 5 | Device testing, screenshots, App Store submission | — |

## Owner prerequisites

- Apple Developer Program membership, a distribution identity and both provisioning profiles for GitHub. Direct upload also requires a team App Store Connect API key.
- Only the separate Codemagic workflow requires a linked Codemagic account.
- Completed legal details and a privacy policy URL; a reviewer demo account.
- **Before Google/Apple sign-in works in the app:** add `movo://auth-callback` to Supabase → Authentication → URL
  Configuration → Redirect URLs, and enable the Apple provider. Email codes work without this.
- Paid plans must use Apple's In-App Purchase on iOS. MOVO includes a StoreKit purchase/restore flow, but `MOVO_STORE_BILLING_ENABLED` must stay disabled until signed TestFlight verification, App Store Connect products, notifications, entitlements and expiry/refund tests pass. Do not activate purchases using client-only plan status or bypass the server verification gate.
- Apple TestFlight purchases are **Sandbox** purchases. The owner-requested verified-tester policy (2026-11-22) accepts genuine, Apple-verified Sandbox subscriptions and Google-verified license-test subscriptions for their bound MOVO account after the targeted billing migration is deployed. Test access follows store expiry/refunds, is never paid revenue and earns no paid-referral rewards. See [tester setup](commercial/STORE_BILLING_SETUP.md#verified-tester-subscriptions-2026-11-22). A signed IPA alone is not a real purchase acceptance test.

## Codemagic (phase 4)

`codemagic.yaml` → workflow **iOS TestFlight** (Mac mini M2, Node 26, latest Xcode). One-time setup by the owner:

1. App Store Connect → Users and Access → Integrations → create an API key (App Manager); download the `.p8` once.
2. Codemagic → Team → Integrations → Developer Portal → add that key and name it **`MOVO_ASC`**.
3. Optional: Codemagic → the MOVO app → Environment variables → group **`movo_web`**: `REACT_APP_SUPABASE_URL` and
   `REACT_APP_SUPABASE_ANON_KEY`. These public values already come from `.env.production` (2026-11-12); set the group
   only to override them. Never the service role key. The build fails if the app would lack the cloud connection
   (`scripts/check-bundled-cloud-config.cjs`).
4. Inspect App Store Connect for the existing app record with bundle ID `com.nasrinai.movo`; reuse it. Confirm a single record and resolve the public name before upload. Another Finance app already uses MOVO. Do not create another bundle ID to work around a name or duplicate-app concern.
5. Complete the identity, rights, single-record and metadata evidence in the [submission packet](app-store/APP_REVIEW_PACKET.md). The signed workflow checks this before archiving/publishing; pending evidence intentionally holds the workflow.
6. Once those gates are satisfied, start **iOS TestFlight** in Codemagic, or push a tag `ios-vX.Y.Z`. Codemagic creates the distribution
   certificate and profile, builds, signs (build number = Codemagic build number) and uploads to TestFlight. Verify the actual signed build and live backend before public submission.

All iOS users receive the same original-only artwork policy: generated card illustrations and generic identification labels, with the unverified public media packs excluded from the binary. Source assets and saved selections are retained. Terms includes bundled third-party software notices. A successful technical build establishes neither ownership nor Apple approval. The legacy tutorial-media workflow is documented separately and must not reintroduce unreviewed media into iOS output.

## CI

`.github/workflows/ios-build.yml` compiles the app for the iOS simulator (unsigned) on `macos-26` with Xcode 26 for
every PR that touches `ios/`, `src/` or the Capacitor config. It proves the Swift compiles; it does not sign or upload.

## Known limits

- Native Sign in with Apple (the system Apple ID sheet) is not used yet; Apple sign-in goes through the browser sheet.
- Notifications are local (shown while MOVO runs or is resumed); there is no server push yet.
- The visual result of the glass bars has to be checked on a device or simulator (first TestFlight build, phase 4).

## Release safety gates (2026-11-11)

The current unsigned macOS workflow also compiles the **Release configuration** for a generic physical iOS target, executes packaging contract unit tests, boots an iPhone Simulator, opens a Siri deep link and uploads a smoke screenshot. This proves native **compilation and startup**, not Apple signing, real login, cloud sync or on-device payments. The workflow is deliberately triggered by changes anywhere in `src/`, `api/`, `ios/`, `public/` or release infrastructure.

`scripts/check-ios-release-readiness.cjs` fails closed when a bundled-web app is accidentally converted into a remote wrapper; the native bundle ID changes; signing, icon or permission metadata disappears; or native auto-finishing of transactions is enabled. It checks the **actual** App Store icon is an opaque 1024×1024 RGB PNG. Run `node --test scripts/check-ios-release-readiness.test.cjs && node scripts/check-ios-release-readiness.cjs` before every archive.

Codemagic uses locked dependencies, checks for Xcode 26+, and signs only through the owner's `MOVO_ASC` App Store Connect integration. Configure `movo_web` with the public Supabase URL and publishable/anon client key; never place service-role secrets, Apple signing private keys or database passwords in the iOS bundle. An uploaded TestFlight build must be independently inspected in App Store Connect.

**Mandatory owner and tester acceptance gates, not automated by this source repository:**

1. Confirm Apple Developer membership, the `com.nasrinai.movo` App ID, signed App Store IPA, valid provisioning and TestFlight processing. No signed build has yet been verified here.
2. Test fresh OTP signup, auto-continuation, returning session, Google and Apple callbacks, background/foreground lock, biometric cancel and sign-out on a real iPhone.
3. Verify that offline account/transaction writes load after force-quit, reconnect through explicit Sync local to cloud, keep cents exact and never cross Supabase user ownership boundaries.
4. Test receipt capture, photo picker, microphone transcription, Siri review and local notifications with granted, denied and revoked permissions.
5. Validate account deletion, restored purchases, canceled purchases, auto-renewal, server notifications, refunds and expiration. Use Apple's Sandbox through an isolated staging entitlement environment; do not grant production paid/referral credits for Sandbox receipts.
6. Produce and inspect Xcode's privacy manifest report for the app and all included Capacitor and other third-party SDKs. Complete App Store privacy disclosures, age rating, legal and support URLs, support contact, review notes and sample credentials.
7. Complete the App Store Connect export compliance questions for the signed build and submit any documentation Apple requires for the selected distribution territories, including France when applicable. [Apple's export compliance documentation](https://developer.apple.com/help/app-store-connect/reference/app-information/export-compliance-documentation-for-encryption)
8. Validate small and large iPhone layouts and keyboard/safe-area responsiveness using the **final signed TestFlight artifact**.

**Release decision:** Do not mark public iOS distribution ready until these gates have evidence. Vercel Sandbox access returned `402 payment_required` during this audit; resolving that billing restriction is an external requirement, not a code patch.
