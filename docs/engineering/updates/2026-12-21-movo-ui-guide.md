# MOVO walkthrough, Friends and responsive controls

21 December 2026 · Codex · `feat/finish-movo-ui-guide` · [Base 13ec4c04](https://github.com/nasrinaiv0/movo/commit/13ec4c0451f14254b151173aeb6d534269b14c19)

The owner asked to finish seven items from the December 16 audit in a single PR. This change preserves the existing compact MOVO guide. It adds a separate **Interactive tour** in Settings and Help Center. First-time users see it after accepting the setup agreement. A later legal revision does not restart the tour.

## What to try

| Wallet on first use | Automation previews | Wider switches in Arabic |
| --- | --- | --- |
| ![Aries highlights Wallet on the bottom navigation](evidence/2026-12-21-movo-ui-guide/wallet-tour.png) | ![Settings shows both automation previews](evidence/2026-12-21-movo-ui-guide/automation.png) | ![Switches mirror in the right-to-left Settings screen](evidence/2026-12-21-movo-ui-guide/switches-rtl.png) |

The tour highlights real controls. Tap the topic title to jump between lessons outside a form. Tap Aries to minimize the instructions, or close the tour. The bank, card, e-wallet, rewards, expense, income and transfer lessons use regular forms. **Saving creates real entries.** Close a form to move on without saving. The automation lesson opens the existing illustrated iPhone Shortcuts and Google Pay chapters. Setup still requires the usual eligibility checks. Appearance covers theme, accent, glass, scenery and text. Financial planning explains net worth, the signed-in sections, plans and limits.

| Manual expense tracking | Dinner logged in MOVO | Store downloads |
| --- | --- | --- |
| ![Aries with a paper ledger and receipts](evidence/2026-12-21-movo-ui-guide/friends-paper.png) | ![Aries celebrates above an example dinner split](evidence/2026-12-21-movo-ui-guide/friends-logged.png) | ![Color-coded App Store and Google Play download links](evidence/2026-12-21-movo-ui-guide/store-codes.png) |

![Default desktop Home with separate activity and planning columns](evidence/2026-12-21-movo-ui-guide/home-desktop.png)

These screenshots show isolated web renders with fictional data. They include two sampled frames of the guest animation. The referral code and points are fixture values.

## Implementation and review

- `src/App.js`, `src/components/LiveGuide.*`, `liveGuideSteps.js`, `useGuideAnchor.js`, `MovoGuide.js`, `ui.js` and screen and sheet anchors implement the tour. The ring follows layout, scrolling and viewport changes. A guided sheet includes the instructions in keyboard traversal. The guide pauses for unrelated dialogs and videos and ends when locked or when the owner changes. On iOS the tour temporarily uses the existing web controls for highlighting. Closing it restores native navigation. `ios/App/UITests/MOVOAcceptance.swift` dismisses it through its accessible close button before checking the native rail.
- `src/components/FriendsExample.*` and `FriendsSheet.js` animate a fictional dinner split for guests. Motion pauses on demand and when hidden. Reduced motion shows the final pose. The chat placeholder in `NasrinAIChat.js` stops changing while someone types. `NasrinAIChat.css` avoids counting the keyboard twice when a right rail already fits the visible viewport.
- `src/components/DockRefraction.js` and `src/LiquidGlass.css` refract the backdrop separately from the controls. A bounded cache reuses eight recent geometry maps. WebKit gets additional contrast behind scrolling titles.
- `src/Responsive.css`, `src/App.css`, `Home.js`, `EditableBoxes.js`, `NotchedBox.js`, `lib/notch.js`, `Transactions.js`, `Wallet.js`, `Icon.js`, `Cashback.js` and `ScheduledTransactions.js` adapt the default desktop layout, long labels, filters, and 58 × 34 switches with 44-pixel hit areas. Explicit dashboard layout choices take priority. Consent checkboxes stay checkboxes.
- `ReferralSheet.*`, `MovoQrCode.*`, `roundStoreQr.js` and `storeQrLogos.json` add the flight scene and contrasting rounded store codes. The marks are embedded from [Apple](https://developer.apple.com/assets/elements/icons/app-store-s/app-store-s-96x96.png) and [Google](https://www.gstatic.com/images/branding/product/1x/play_prism_96dp.png) under the owner's stated authorization. Store codes retain a four-module quiet zone and high error correction. Unrecognized encoder output keeps its original paths. The download and attribution handlers are unchanged.
- `src/i18n/catalog/zzzz-friends-example-20261216.js`, `zzzz-live-guide.js`, `src/i18n/locales/` and `scripts/i18n-extract.js` provide the new copy in the 11 full translated catalogs and keep DOM selectors out of the translation queue.

## Verification

- `npm run typecheck`, `npm run i18n` and a production web build with CI enabled passed. The catalog has 3,618 strings across 12 complete languages including English. The 85 limited languages retain their fallback behavior.
- `CI=true npm test -- --runInBand` passed all 2,550 tests in 338 suites. A first pass caught the missing See All action on short lists and translation extraction of selector strings. A later run during parallel builds saw an account-isolation timing failure on the startup screen. The focused rerun and full suite both passed without changes to that test or account logic.
- `python3 -B scripts/test-ios-simulator-smoke.py` passed 68 harness tests on Linux. Swift compilation and simulator execution require macOS.
- `scripts/ui-qa/device-compatibility.cjs` passed 37 checks each in English and Arabic against the production bundle. The browser simulated hinges, keyboard sizes and iOS layout classes. The test preserved the draft on resize and confirmed the expected ₱87.91 after reload. A reduced-motion breakpoint change used to replay the sheet entrance, and the portrait keyboard placed the chat input above the viewport. Both failed before the fixes and passed afterward.
- The live guest path was checked at 59 positions in Chromium and WebKit with local synthetic entries. The test saved ₱500 and ₱200 in starting balances, linked a debit card, recorded ₱20 expense, ₱80 income and a ₱50 transfer. The resulting ₱760 balance confirms the transfer did not change the total. The previews opened at 224.6 and 293.4 seconds. The production bundle passed all ten topics at 320 × 568, 390 × 844 and 1280 × 800 in Chromium and 390 × 844 in WebKit. The new `scripts/ui-qa/live-guide.cjs` runs on a loopback server with external requests and writes blocked. Run with Playwright installed and `GUIDE_BUILD` pointing to a local bundle. Optional settings are `WIDTH`, `HEIGHT`, `WEBKIT=1` and `GUIDE_BROWSER_PATH`.
- `scripts/ui-qa/referral-v2.cjs` now decodes thumbnail and enlarged screenshots in the existing four-width Chromium fixture and checks keyboard focus restoration. Separate production-origin fixtures decoded 136 of 136 images across 17 scenarios per engine in Chromium and WebKit, including dark mode, large text, RTL and guest links. No store requests were made.
- Reviewed desktop, small phone, German and Arabic layouts. Checked Friends pause, resume, offscreen suspension, reduced motion and guest sign-in. A Chromium double-density trace showed no new displacement maps during repeated navigation and two scroll passes. Both median frame intervals were 16.7 ms with individual stalls up to 200 ms during concurrent work. This does not certify hardware performance.

## Security, coordination and rollback

No schema, API, entitlement, payment, release workflow or credential changes. The guide stores no financial values or progress. It never submits a form or accepts an agreement. It uses the existing account and transaction handlers when the user chooses to save. The guest story is explicitly labeled sample data. No production access was used.

Reviewed open PRs [#493](https://github.com/nasrinaiv0/movo/pull/493), [#504](https://github.com/nasrinaiv0/movo/pull/504), [#508](https://github.com/nasrinaiv0/movo/pull/508) and [#512](https://github.com/nasrinaiv0/movo/pull/512). Release evidence remains separate. Reconcile the first-launch sequence and native switches with #508 before combining them. Recheck Home and Planning with #504 and owner transitions and navigation with #512.

Revert this PR and rebuild to restore the previous UI. No data migration or cleanup is required. Entries users deliberately saved will remain. Review the PR checks and independently verify physical iPhone, iPad and Android interaction, camera scans and authorized cloud setup before rollout. No merge, store upload or production deployment was requested.
