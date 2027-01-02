# MOVO

The [mobile handoff](docs/engineering/handovers/2027-01-01-mobile.md), updated 2 January 2027, covers the open reviews, simulator results and [next release steps](docs/engineering/handovers/2027-01-01-mobile.md#next-release). The last signed builds, iOS 1.0.49 and Android v234, predate the subscription recovery changes in [#551](https://github.com/nasrinaiv0/movo/pull/551).

**Public submission is on hold.** The build checks passed on 7daaa4c. The [store checks](docs/engineering/handovers/2027-01-01-mobile.md#store-checks-on-2-january) require reviewer evidence for the release candidate.

## Build for Apple or Android

For iOS 1.0, [check every App Store description](docs/store-compliance/README.md#apple-subscription-listing) for the Terms of Use link before submitting for review. Signing or uploading an IPA leaves those descriptions unchanged.

After the approved release PR merges, open a production build below. Select **Run workflow** on **main**. For a signed build, tap **Download** in the successful run summary. Open the ZIP in Files within seven days.

Both builds check [iPhone and iPad](https://github.com/nasrinaiv0/movo/actions/workflows/ios-build.yml) on the merged commit. If GitHub reports that a simulator received no Mac and ran zero steps, retry that simulator job as soon as the run ends. [Leave any release still waiting open](docs/store-compliance/OWNER_RELEASE.md). It can pick up the retry without a duplicate request.

| Build | Download |
| --- | --- |
| [Build Google Play Production AAB](https://github.com/nasrinaiv0/movo/actions/workflows/google-play-release.yml) | Signed `app-release.aab` |
| [Build Apple Production IPA](https://github.com/nasrinaiv0/movo/actions/workflows/apple-app-store-release.yml) | Signed `MOVO.ipa` for either iPhone choice. Watch alone is test-only. |

On Apple, the device list defaults to **iPhone + iPad + Duo + Apple Watch**. Select **iPhone + iPad + Duo** for the same iOS app without the companion or a Watch profile. MOVO is one app for all three, so there is no signed build for a single device. The **(test only)** choices check one device or all of them in the simulator, without signing. MOVOWatch depends on MOVO for iPhone. Check the run summary for the test result. There is no Watch IPA.

For either [iPhone build](docs/app-store/GITHUB_IPA_RELEASE.md#each-release), leave **Download IPA only** selected to save a signed artifact. **Reuse existing signing only** prevents profile or certificate creation and disables both uploads.

For a build you can test and later submit to Apple, the configured owner selects **App Store Production Build** on a fresh run of `main` and leaves **Reuse existing signing only** off. This signs once, uploads that exact IPA to [TestFlight](https://appstoreconnect.apple.com/apps/6848014802/testflight/ios) and checks Apple’s processing and App Store eligibility. [TestFlight Internal Build](docs/app-store/GITHUB_IPA_RELEASE.md#delivery-review) is restricted to internal testing. Apple cannot promote it. **Check latest Apple build** is read-only. [Public distribution and submission](docs/app-store/GITHUB_IPA_RELEASE.md#public-distribution) remain separate. No option submits to App Review.

For Android, keep **Download AAB only** selected. GitHub saves the signed bundle as a run artifact for seven days. Any upload to [Play Console](https://play.google.com/console) requires separate authorization and applicable checks.

For tests only, use [Build Android Test AAB](https://github.com/nasrinaiv0/movo/actions/workflows/android-test-aab.yml) or [Build iOS Simulator](https://github.com/nasrinaiv0/movo/actions/workflows/ios-build.yml).

No form fields, extra files or reviewer keys are needed to start either build. GitHub uses the existing credentials, selects the build number and checks CI and signing. For Android, compare the certificate SHA-256 shown in the run with the upload certificate in Play Console and confirm the code is unused before upload. Check applicable store declarations and rights for either app. If blocked, open the [run diagnostics](https://github.com/nasrinaiv0/movo/actions/workflows/production-readiness.yml) or [setup guide](docs/store-compliance/OWNER_RELEASE.md). Submitting for public review remains a separate decision.

## Project notes

[Rewards code rollout](docs/engineering/updates/2026-11-30-rewards-codes.md) describes the gated Profile → Refer MOVO form, code issuance and staging validation.

[Adaptive device compatibility](docs/engineering/updates/2026-11-22-adaptive-device-compatibility.md) adds fold-aware window handling, adaptive UIKit navigation, iPad/landscape packaging and accessible Apple Watch/Wear OS companions. Source and browser checks do not certify physical devices or store releases; native CI and device acceptance are tracked in that handover.

[Verified tester subscriptions](docs/engineering/updates/2026-11-22-verified-tester-subscriptions.md) merged in #333. The November rollout records the owner-approved tester migration `20261122064410` and verification of its function, permissions and RLS. On December 8 the public billing check reported Google Play enabled and Apple disabled. Real tester purchase, restore and second-device acceptance are still pending. See the [current release readiness evidence and decisions](docs/compliance/2026-12-08-release-readiness.md).

MOVO is a financial-tracking web app prototype with a calm, iOS-inspired interface.

2026-11-22: #330, #331, #291 and #274 are merged after their applicable checks passed. The [current source-merge and Android recovery handover](docs/engineering/handovers/2026-11-22-source-merges-android-recovery.md) records exact commits, 1,767 JavaScript tests and complete fresh-emulator acceptance. React/CRA, Supabase, Capacitor/UIKit, account identifiers and financial history are preserved.

The November 22 handover records Android device-copy and server-denial fixes, an HTTP 402 hosting restriction, and the signed update still needed for installed build 21. It also tracks stock-provider configuration, authenticated Cloud Run deployment and a reported balance discrepancy.

[Hosting resilience](docs/MOVO_HOSTING_RESILIENCE.md) · [Google Cloud Run deployment](docs/CLOUD_RUN_DEPLOYMENT.md) · [Full audit](docs/audits/2026-11-21-full-movo-audit.md) · [iOS interface review](docs/audits/2026-11-20-ios-interface-review.md) · [App Store review packet](docs/app-store/APP_REVIEW_PACKET.md). Source validation does not establish live availability or store acceptance.


## UI redesign (mockup match)

The front end follows the supplied mobile mockups: floating bottom navigation with a bare Quick Add Plus for logging a transaction or opening NasrinAI chat, Home, Wallet (All / Cards / Bank Accounts / E-Wallets, card carousel, "Your Cards" and "Choose Theme" sheets), Transactions (All / Income / Expenses / Transfers, month picker, breakdown, day grouping, sort chips), Profile, Edit Profile, Settings, Appearance, Notifications (list, detail, settings), and Light / Dark / System / Blue / Purple / Orange / Custom themes with six accent colours.

- New users start empty; MOVO does not ship a sample-data mode. Tests and audit screenshots use explicitly synthetic fixtures. Financial comparisons use recorded history.
- Bank, e-wallet and merchant logos use approved curated sources through BrandLogo, with the MOVO mark as fallback; bundled subscription icons retain their trademark notice.
- Settings: Plan & Usage shows this account's real usage and store-verified Pro and Pro+ entitlements. Native subscription billing is available only after matching App Store / Google Play products and server credentials are configured. App Lock sets a 4–6 digit passcode on this device (PBKDF2-SHA256 hash, never the passcode) with optional Face ID / Touch ID via WebAuthn; it re-locks after a minute in the background and does not encrypt records. "Forgot passcode" wipes Movo data on this device. Push alerts (renewals, limits, monthly report, money tips, new sign-ins, updates) are shown by this browser while Movo is open or installed; there is no server push and no email yet. Quiet hours hold device alerts. Auto Categorization picks a category from the description in any of the 12 app languages, and reuses your own earlier choice for the same description first. Spending limits cover an account, merchant or category (including one you type) per day, week, month or year.
- NasrinAI chat: the composer is pinned just above the tab bar; Enter adds a new line and only the send button sends. A shortcut row opens Expense, Income, Transfer, Scan receipt, Budgets, Renewals, Transactions and Accounts, and answers Today / This month from this device's records (never sent to NasrinAI). Asking for a chart, graph, breakdown, trend, income vs expenses or a budget chart draws it from this device's records (`lib/chatCharts.js`), offline and on any plan. Chat logging also reads Filipino ("Bumili ako ng saging 20 pesos gamit ang savings account ko") and picks the named account.
- Duplicate guard (`lib/duplicates.js`): an entry with the same direction and amount, within a day, and a matching merchant (on the same or no named account) is treated as already logged. Chat shows "Already logged … Not added twice" with *Log anyway*; manual saves and receipt scans warn once (Save again to log anyway); bank and wallet notification links are skipped with a notice. CSV import keeps its own fingerprint check.
- Logged moment: saving a transaction shows the Movo wallet mark with a drawn check (calm ease-out, reduced-motion aware).
- Adaptive interface (`lib/layout.js`, `DeviceDesigns.css`): phones keep the bottom dock. Desktops (≥1100px) get a sidebar with every destination, a list with a permanent details pane and, from 1360px, a three-column Home. Tablets (≥768px) get an icon rail with list and details; upright tablets slide records in from the side. Open fold phones keep the dock and give list and record one half each, with nothing across the crease. The iPhone Duo keeps the bars iOS places and shows a record in its second half. Large text returns narrow halves to one column. It switches on resize, rotation and folding.
- Elevation: three soft, neutral shadow levels (`--elev-1/2/3`) plus `--elev-card`; no tinted halos, and the card scroller leaves room so shadows fade out instead of clipping.
- Streak badges (`lib/streak.js`): a day counts when Movo is opened; 3, 7, 14, 30, 60, 100 and 365-day badges glow in their tier colour, stay earned after a reset, show a one-time ring and glint when unlocked, and sync with preferences (merged by latest day and best streak).
- [Phone automation](docs/secure-phone-automation.md) offers local previews and 12 background recipes for six iPhone sources. Use **Copy key** only in the Authorization header. Generated prompts contain a placeholder.
- On iOS 16+, Shortcuts can open ten MOVO actions, including reviewed income, expenses, own-account transfers, spoken transactions and payment alerts. Siri can also open pages by name, such as “Show my money flow in MOVO”, and hide balances. It never reads amounts aloud. [Eligible iOS 27.3 development and internal TestFlight builds](docs/APPLE_SDK_INTEGRATION.md#siri-ai-developer-preview-on-ios-273) also expose the three structured reviews to Siri AI. Each review requires Save.
- **Sign up** and **Sign in** both use passwordless authentication with Apple, Google or a one-time email code. The first successful verification can register an account. Both screens link to the Terms of Service and Privacy Policy. MOVO checks for a current agreement on the selected profile before opening the dashboard. Apple and email codes need Supabase configuration (see `docs/NASRINAI_CHAT_INTEGRATION.md`).
- Cards follow the owner's card spec: landscape cards like a real debit/credit card (chip at the ISO contact position), portrait cards like the vertical BPI reference. Bank logos are curated Google favicons; anything without a logo shows the MOVO mark.
- Transaction categories follow `docs/TRANSACTION_CATEGORIES.md`: 12 compact categories for quick entry with an optional subcategory (22 detailed groups, 233 subcategories) or Needs review. Stored as stable ids (`transport:ride_hailing`); older labels map on read, custom text is kept. Receipts, chat, voice and automations share one rule set that asks for review instead of guessing when signals disagree.
- Streak badges show the MOVO mark, with Bronze (3/7/14 days), Silver (30/60), Gold (100) and Platinum (365) finishes. Pro unlocks every badge up to Gold and Pro+ unlocks Platinum, whatever the streak.
- While you were away: on opening MOVO (or returning after 2+ minutes), a sheet lists what was logged since the last visit, grouped as Wallet payment, Google Pay, Auto (including bank alerts and voice shortcuts) and Manual, plus phone automations that could not be logged (no matching account, unclear amount, rate limit, server error). Those are kept server-side in `movo_automation_inbox` (owner-only RLS, migration `20261102020000`) and can be logged to a chosen account or dismissed.
- Owner studio (`/owner`, migration `20261204090000_owner_app_studio.sql`): the owner changes the holiday theme (off, holiday calendar, or one theme between dates), the loading screen (name line, tagline, colours, holiday decorations, dates), an announcement (shown once in the middle of the screen, in Notifications and as a device alert) and the Rate MOVO request rules without a release; records App Store / Google Play downloads, ratings and reviews copied from the store consoles; searches every account by email; and customizes the console's Overview. Apps read the public settings from `movo_app_config` (read-only for clients) and cache the last good copy; people can turn holiday themes off in Settings → Appearance.
- Every record belongs to an account: nothing is logged (chat, form, scan or automation) until an account or card exists.
- Reference IDs: scanned receipts and automation links record the reference / transaction / invoice / OR number and the time; details show "Date & time" and "Reference ID", and a matching reference marks a duplicate.
- Voice dictation: recognized speech stays in the composer for review; only Send submits it. NasrinAI transcription has a server-only OpenRouter STT fallback using the existing key, without financial records or user identifiers. Errors, interruptions and leaving the page release the microphone; a bounded request deadline prevents stuck Listening. Normal Stop finishes the last clip, including quiet iPhone recordings. Common money questions (spending, income, balance, top categories, limits, renewals, latest record) are answered from this device (`lib/localAnswer.js`); other questions go to NasrinAI.
- Wallet cards (`components/CardDeck.js`): in landscape format the chosen card sits in front of a stack and the others peek below as strips (tap or swipe to bring one forward); in portrait format cards turn on a 3D cylinder as you swipe.
- Receipt scanner: take a photo or upload an image or PDF up to 15 MB. Choose AI analysis with per-receipt consent or basic text recognition on the device. Pick the paying account to convert a foreign total automatically, enter the statement amount if needed, and log directly. The transaction note keeps the original receipt total and the review shows the date and source of the estimate.
- **Liquid Glass** (Settings → Appearance): translucent, blurred surfaces on cards, nav bar, buttons and sheets. A *Glass clarity* slider runs from Frosted to Clear and can be switched off entirely. An optional *Glass effect* switch (off by default) adds a thin rim light and soft sheen to glass surfaces; the iPhone app's native bars keep their system material either way. On iOS, the Wallet filters and five account actions use system button glass when enabled. Header icons keep the accent color and text links such as All themes stay plain. Nav bar and sheets keep a minimum opacity so text stays legible, and `prefers-reduced-transparency` falls back to near-solid surfaces. On the web and Android the bottom bar, header buttons and sheets are drawn with `@moerat/liquid-glass`, which really bends the page behind them; browsers without WebGL2 workers show a plain frosted look.
- **Motion**: direction-aware screen transitions (push/pop/tab), staggered entrances, count-up balances, self-drawing donut/sparkline/bars, a sliding glass pill in the tab bar and a sliding selector in filter chips, spring bottom sheets with swipe-down dismiss, glass sticky headers on scroll. All motion is disabled when the device requests reduced motion.
- Buttons use 44 px touch targets, iOS-style press feedback, filled SF-style tab icons, and squircle icon tiles.
- Preferences retain their existing fields inside separate guest/account snapshots. The legacy `movo.preferences.v3` key contains only allowlisted appearance/setup settings; unassigned legacy records are preserved for explicit recovery.

Owner-preference isolation is being hardened in `fix/owner-preference-isolation`: financial preferences and custom artwork use explicit guest/account scopes; ambiguous legacy copies are retained for recovery. See [audit execution handoff](docs/engineering/handovers/2026-11-20-audit-gap-execution.md) for validation and remaining release gates. This source change is not yet a deployed release.

## Current functional scope

### Implemented frontend behavior
- Responsive Home dashboard and five-item navigation.
- Exchange Rates screen (Menu → Exchange rates): multi-currency converter, searchable currency selector, tracked FX pairs, manual refresh, cached reference-rate timestamps, stale/fallback status and historical daily-rate charts (1W/1M/3M/1Y). FX requests send currency codes only; the upstream free feed is a reference-rate service, not a tick-by-tick executable quote.\n- Crypto market (Menu → Crypto market): provider-backed searchable market list, rank/price/24-hour change/market cap/volume, sort controls, local watchlist, coin detail and historical daily-price chart windows (24H/7D/30D/90D/1Y where the provider plan permits). Market data is delayed reference data, not trading quotes. Crypto watchlist and manual portfolio holdings stay in MOVO preferences. Portfolio supports quantity, acquisition date, optional average cost, market value and unrealized P/L when matching-quote provider prices are available; no implicit FX conversion is used. Crypto values never enter cash/income/expense totals.
- Balance visibility toggle that masks balances and transaction amounts.
- Income and expense totals are calculated from posted records; internal transfers affect account balances but never inflate income, expenses or net activity.
- Account balances derive from opening balances plus routed ledger entries. The Savings tile sums eligible non-cash account balances (excluding credit cards and cards whose debit/credit kind is unknown); it is distinct from monthly net cash flow.
- Week/month/year period selection and spending-category breakdown.
- Create, edit, and delete transaction records; create, edit, and archive tracked accounts.
- Record income, expenses, and transfers; transfer records do not move money between financial institutions.
- Search and filter transactions, review recent activity, and view calculated totals and category breakdowns.
- Import CSV statements through a local parsing and review step; export available records to CSV.
- Passwordless email one-time-code, Google and eligible Apple authentication paths, subject to deployment configuration and provider availability.
- Optional cloud account/transaction storage through the authenticated repository with Supabase Row Level Security (RLS). Local-only mode is specific to the browser profile or native installation.
- Financial integrity hardening (#328, merged as `45b9e968`; migration `20261119222104` applied after explicit approval): transaction updates/deletes use owner-checked sync/reversal RPCs, linked payments cannot change posting status without reversal, and account-backed allocations count only posted transactions. Cloud reset reverses transaction effects atomically and verifies the expected owner. See [validation and rollout](docs/engineering/updates/2026-11-19-finance-integrity-audit-fixes.md) and the [current execution handover](docs/engineering/handovers/2026-11-20-audit-gap-execution.md); do not replay repository migration history against production.
- **Profile → Friends** includes QR invites, opt-in username search, and recipient-approved friend requests. Open a connection from the Friends page to see the sections they approved. Each person can preview, replace or revoke their own shared summary for that connection. Profile photos sync privately to the signed-in account and update the profile and menu avatars. Settings → Appearance → Colour-coded icons turns the Menu and Profile icon colours on or off.
- Preferences follow the signed-in person: card styles, layouts, theme, accent, subscriptions, plans and custom sticker artwork are saved to `public.user_preferences` (owner-only RLS, migration `20261030160000_user_preferences.sql`, test `supabase/tests/user_preferences_isolation.test.sql`) and load on any device after sign-in. Local-only mode keeps them in this browser.
- NasrinAI chat answers from MOVO data only: the proxy never continues NasrinAI-side conversations (whose documents or memory could leak in), sends `context_scope: "movo"`, and passes recent turns from MOVO's own chat history.
- Wallet card actions: View Details, Add amount (Transfer into this account, or Manual top-up), Limits, More. A plus button beside the view toggle adds a card, bank, e-wallet or cash account.
- Movo brand mark (`components/MovoLogo.js`), app icons and a loading screen in `public/index.html` whose mark eases between the green and graphite colourways.
- MOVO starts empty. On first open, the [MOVO guide](public/movo-guide-v3.mp4) opens muted. Choose **Get started** at any time to see **Sign up**, **Sign in** and device-only setup with optional file import. The guide is also available from Welcome, Settings and Help Center, with [timed English captions](src/components/guideTimeline.json) and a transcript. Its fictional examples stay inside the recording. Welcome pairs a silent [screen montage](public/movo-welcome-v1.mp4) with rotating Gold, Platinum and Silver MOVO cards. Reduce Motion keeps the illustration still. New profiles confirm the age and policy agreement before seeing the optional plan offer. See the [onboarding notes](docs/engineering/updates/2026-12-20-first-open-and-ios.md).
- Log transactions by chatting: type "Spent 250 on Grab", "Grab 250", "Salary 50000" or several lines in NasrinAI. Lines are parsed on the device (amount, currency, merchant, category, yesterday/today, account mentioned), saved like any record, and shown as a card with Undo. Works without signing in; questions still go to NasrinAI only after sign-in and consent.
- Menu tab (replaces Profile in the bottom nav) with Profile, Subscriptions, Plans and Limits.
- Subscription tracker: catalog of 120+ apps and services, including US and Philippine providers listed first for those regions, shown with each service's own logo downloaded once from its official website by `npm run brands` (`scripts/fetch-brand-logos.mjs`, validated, saved to `public/brands/` and served from MOVO's origin so the app never contacts these companies), falling back to Simple Icons marks (`src/lib/brandMarks.js`) and then initials under a trademark notice that MOVO is not affiliated with or advertising for them, or custom entries, weekly/monthly/quarterly/yearly cycles, upcoming list, renewal calendar and insights. Stored on this device only (`subscriptions` in preferences); MOVO reminds, it never charges or cancels anything. A renewal can be logged as an expense.
- NasrinAI daily briefing and money tips: rule-based summary (spending vs last month, top category, largest purchase, savings rate, renewals this week, budgets) and tips, computed on the device from the user's own records. Shown once a day on open (Settings toggle) and pinned at the top of Notifications to reopen anytime; nothing is sent to the AI unless the user opens the chat.
- Separate, explicit consent for sharing a limited user-scoped financial snapshot with NasrinAI. Production chat authentication still requires verification.
- Private friends through Profile. Share a single-use invite via a QR or HTTPS link, accept explicitly, and remove a connection from either account. Native sharing uses the platform share sheet.
- Terms of Service, Privacy Policy, Help Center, onboarding acknowledgement, and privacy-request contact links.
- Refer MOVO uses a personal QR and short code. New members earn 20 points after in-app verification and 100 after the first confirmed paid charge. When enabled, Android and web redeem 500 points for one month of Pro or 750 for one month of Pro+.
- Light/dark/system appearance, accent colors, balance visibility, and browser preferences.
- Accessible sheets with keyboard focus handling and Escape dismissal, plus automated UI tests and a production build gate.
- Baseline HTTP security headers on Vercel.

### Data and privacy boundaries
- New installations start empty. Synthetic records are used in tests. Legacy sample transactions are filtered when local records load.
- Current clients encrypt local wallet accounts and transactions, the offline workspace and supported queued ledger writes at rest. Web keys are bound to the browser profile and native keys to the installation. Attachments, exported files and other preferences can fall outside the vault. Local-only records stay on that device. Clearing storage or losing its key can make unsynced records unrecoverable. [Finance vault](src/lib/financeVault.js)
- In cloud mode, account and transaction requests use the authenticated MOVO repository; access depends on the deployed Supabase configuration and database RLS policies. Do not assume cloud access is available until sign-in and owner-isolation checks have been verified in the target deployment.
- NasrinAI chat requires a signed-in cloud session and a separate, explicit consent step. The intended payload is the user's message plus a limited, user-scoped snapshot—not general database access. Production upstream authentication was returning HTTP 401 on 2026-10-29, so live chat must be treated as unverified until a successful authenticated request is confirmed.
- MOVO does not currently connect to banks, read private Apple Pay history, initiate payments, or control/block cards. Push and email notification delivery are not connected; in-app notifications are not an urgent-alert service.
- Displayed balances and totals are calculated from available records and are not verified bank balances or proof that money moved.
- CSV exports can contain sensitive financial information. Store and share exported files carefully; CSV import is parsed locally and reviewed before saving.

### Working with Codex or Claude

Either agent can take any task from design through verification. Start with the [MOVO 2.0 implementation plan](docs/MOVO_2_PLAN.md), [AGENTS.md](AGENTS.md) and [CLAUDE.md](CLAUDE.md).

For a missing iOS build, run `/movo-testflight` in Claude Code or follow the [read-only checks](.claude/skills/movo-testflight/SKILL.md#find-the-affected-job). An upload requires a separate explicit owner request.

### Local development
```sh
npm install
npm test -- --runInBand
npm run build
npm start
```

`npm start` serves the development build on `127.0.0.1:3000` by default. Set `PORT` to change the port. Set `HOST` only when you need another trusted interface. Host and origin checks stay enabled. `HTTPS=true` and the CRA certificate variables are supported.

Production builds run the test suite before building. GitHub Actions also runs the test suite and build on feature-branch pushes and pull requests targeting `main`.

### Stock market data

`GET /api/stocks` stays off until the owner confirms a provider's display rights. While it is off, the website shows TradingView's own price list and charts in a sandboxed frame, with the credit always visible. The iPhone and Android apps show no stock prices until TradingView permits it in writing. See [how it works and its limits](docs/engineering/updates/2026-12-24-stock-charts-tradingview.md).

### Crypto market data

`GET /api/crypto` needs no key. It shows one reference price a day for 60 coins from [fawazahmed0/exchange-api](https://github.com/fawazahmed0/exchange-api), a free list its authors dedicate to the public domain (CC0 1.0). That list has no market totals, supply or rank, so the app leaves those out. Prices turn off when the newest day is more than three days old. See [how it works and its limits](docs/engineering/updates/2026-12-24-crypto-daily-prices.md).

A server-side `COINBEACON_API_KEY` replaces the free list with faster prices and market totals, only after the owner confirms display rights with `MOVO_COINBEACON_DISPLAY_APPROVED=true`. An upstream failure can use Binance only with separate `MOVO_BINANCE_DISPLAY_APPROVED=true` and verified rights for that endpoint. All quotes are reference data. The client keeps a local watchlist, manual holdings and local price alerts. See the [market data evidence](docs/compliance/2026-12-08-release-readiness.md#product-and-provider-boundaries).

## iOS app
The iOS app wraps this same code with Capacitor (`ios/`, `capacitor.config.json`, `src/lib/platform.js`); the website is unchanged. Builds run in the cloud, so no Mac is needed. See [docs/IOS_APP.md](docs/IOS_APP.md) for phases and prerequisites.

## Native account switching

[Account switching and store setup](docs/MOVO_ACCOUNT_SWITCHING.md) covers Platinum 2.0, the additional edition distinct from the existing Pro+ product labeled Platinum. The switcher is under Profile on iOS and Android. No extra subscription is sold without approved products and live store pricing.

## Production readiness

Draft PR #347 now contains the dedicated Friends workspace candidate: chats, profiles, discovery, QR invitations and privacy/settings reuse the existing chat and financial-sharing contracts. See the [November 27 implementation, rendered evidence and release gates](docs/engineering/updates/2026-11-27-friends-workspace-execution.md). Local verification does not authorize production: exact-head native CI, moderation/legal review, migration/restore approval and signed-device/store acceptance remain required.

See the [November 20 production audit and remediation matrix](docs/audits/2026-11-20-full-movo-product-audit.md) for the audited commit, evidence and implementation PRs. Public expansion and paid launch depend on accounting integrity, account isolation and deletion, signed-device sign-in and billing, and store acceptance. Use the latest branch, migration and deployment evidence before making release decisions.

## Icons

All icons share one smooth, rounded iOS-style set (`src/components/Icon.js`): round caps and joins, soft corner radii, filled variants for the active tab. The bottom dock is icon-only with a sliding capsule highlight, a hover capsule and a spring-scaled icon; every tappable icon elsewhere scales smoothly on hover and press.

## Card stickers

Wallet → Cards → **Card style** lets users dress each card with a sticker. The library (`src/lib/stickers.js`) generates 272 original, anime-inspired vector designs (17 motifs × 16 palettes, grouped into Shonen, Ninja & Samurai, Fantasy, Sci-fi, Night and Manga), so they stay razor sharp at any size. Bank logo, chip, card number, holder and balance sit in reserved zones with an automatic light/dark text colour. Users can also upload their own artwork (cropped at 1712×1080 for HD); uploads stay on the device. The choice is stored per card in preferences (`cardStyles`). The library contains no third-party characters or franchise artwork.

## Home ram mascot

Home shows Aries, MOVO’s soft cream ram with curled horns, fluffy wool, little arms and hooves, and a green scarf. The shared vector character (`src/components/AriesMascot.js`, artwork in `src/lib/ariesArt.js`) also welcomes people at sign-in, reacts to plan selection, accompanies bill reminders and savings goals, and guides the welcome tour and Help Center. Fourteen expressions are available in Home → tap Aries → Change mascot → Aries. The gallery is a preview: it never changes financial records or overrides spending moods. On Home, the existing spending thresholds (`src/lib/mascotMood.js`) still select happy, cheerful, disappointed or upset; the feet stay grounded on the balance card and tapping briefly waves and opens the existing message. Photo mascots and the saved `mascotStyle: 'ram'` preference remain compatible. Motion pauses off screen and in background tabs, respects live reduced-motion changes, and can be paused in the expression preview. Aries needs no WebGL, model download or external image service.

Home → mascot → **Plush Zodiac** previews all 12 signs with Calm, Happy and Concerned expressions. Plush Aries is included on every plan. Gold subscribers can also use Taurus, Gemini, Cancer and Leo. Pro+ retains the full collection. Once equipped, a plush portrait reacts to the same Home spending moods as classic Aries. The same plush pictures appear in the widgets and on the Characters card styles. Portraits are bundled with the app, and reduced motion keeps every expression visible without movement.

**Galaxy Zodiac** (Platinum) has eight expressions for each of its 12 signs. In Run the character chases a paper plane; a tap on the mascot on Home starts it too. A C++ engine compiled to WebAssembly moves the existing drawings (`motion-engine/`).

## Motion

Motion is calm by design: no device vibration, no overshooting "bounce" springs, no breathing or pulsing orb. Transitions use a single smooth ease-out curve.


## Financial Planning

The financial planning area tracks loans and debts, money owed to you, savings goals, and goal allocations. Accounting rules separate loan principal from interest, receivable collections from income, and goal reservations from actual assets. The migration in `supabase/migrations/20261031170235_obligations_receivables_goals.sql` has been applied to the Movo Supabase project. Cross-currency transfers and live database behavior remain subject to verification.
