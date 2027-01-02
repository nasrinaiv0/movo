# CLAUDE.md — MOVO

The [mobile handoff](docs/engineering/handovers/2027-01-01-mobile.md), updated 2 January 2027, covers the release baseline, open mobile reviews, remaining device checks and the status of the store listings.

Codex and Claude have equal responsibility for design, frontend, native apps, backend, databases, security, accessibility, testing, documentation and release engineering. Either agent may implement and verify any task end to end. Coordinate overlapping work through the active PR. No handoff between agents is required. Preserve independent reviews and owner approvals. See [AGENTS.md](AGENTS.md) and the [MOVO 2.0 implementation plan](docs/MOVO_2_PLAN.md). Dated branch instructions below document historical work. Read this first, then `README.md`, `docs/PR_WORKFLOW.md` and `docs/PR_PROGRESS.md`.

**2026-11-20 PR #329 follow-up:** See [the current remediation review](docs/audits/2026-11-20-pr329-remediation-review.md). #329 was consolidated into released #327. Continue focused fixes in #330 and development-tool patches in #331. Production currently returns HTTP 402 DEPLOYMENT_DISABLED; do not treat old READY records as availability. No #274 production migration approval is inferred.

**2026-11-20 audit continuation:** Start with [the current audit execution handover](docs/engineering/handovers/2026-11-20-audit-gap-execution.md). Earlier handovers are historical snapshots. Preserve the existing React/Supabase/Capacitor architecture, financial record shapes, accounting rules and navigation; use focused fixes and the existing PRs. Do not restore old pricing, authentication or cache behavior from a historical task list.

**2026-11-09 continuation handover:** Before touching offline/cloud, import, security, trial, or iOS branches, read [docs/engineering/handovers/2026-11-09-claude-post-commit-handover.md](docs/engineering/handovers/2026-11-09-claude-post-commit-handover.md). This dated post-commit snapshot lists the six open draft PRs, the #245→#246 dependency, follow-on safety commits, test boundaries, and unresolved release blockers. Recheck live PR statuses; do not interpret it as merge approval.

## What MOVO is
A mobile-first personal finance tracker (React 18, Create React App) with an optional Supabase cloud mode and an in-app NasrinAI chat. It records money; it does **not** connect to banks, move money, or control cards. Live site: movo.nasrinai.com (Vercel). Repo: `nasrinaiv0/movo`, default branch `main`.

## Commands
```sh
npm install
npm test -- --runInBand        # Jest (react-scripts), all suites
npx tsc --noEmit               # typecheck (also `npm run typecheck`)
CI=true npx react-scripts build  # strict build: lint warnings fail, same as CI
npm run build                  # prebuild runs typecheck + tests first
npm start
```
CI (`.github/workflows/phase1-ci.yml`, job `verify`) runs install → tests → build on PRs to `main` and pushes to `main`/`feat/**`. Vercel builds a preview per PR.

## Layout
- `src/App.js` — app shell: state, preferences, navigation (`go()`), sheets, bottom dock, theme/glass variables.
- `src/screens/` — Home, Wallet, Transactions, Profile, Settings (+Appearance), Notifications, Legal, HelpCenter.
- `src/components/` — `ui.js` (Sheet, Chips, Toggle, Money…), `Icon.js` (single icon set + `NasrinMark`), `CardArt.js` / `CardStyleSheet.js` (card stickers), `NasrinAIChat.js`, `AuthPanel.*`.
- `src/lib/` — `financeRepository.js` (cloud), `localFinanceStore.js` (browser), CSV import/export, `format.js`, `demoData.js`, `motion.js`, `stickers.js`, `supabaseClient.js`.
- `api/nasrinai/` — Vercel serverless chat proxy (server-only secrets).
- `/owner` → `src/owner/` + `api/owner/` — owner console (lazy-loaded; allowlisted UID + MFA aal2; aggregate-only analytics via service-role SQL functions).
- `supabase/migrations/` — schema, RLS, grants; `supabase/tests/` — isolation tests.
- `ios/`, `capacitor.config.json` — the iOS app (Capacitor, SPM). Use `apiUrl()` / `appOrigin()` from `src/lib/platform.js` for API calls and public links, never relative `/api` or `window.location.origin`. See `docs/IOS_APP.md`.
- `src/App.css` — all app styling. Later blocks intentionally override earlier ones (glass, motion, icons, stickers, consistency, borders); append new blocks at the end with a comment header rather than editing scattered rules.
- `src/Elevation.css` — loaded last: every card, sheet, field, key and selector takes its surface and shadow from the levels here (`--surface-lit`, `--raised-lit`, `--well`, `--depth-tile/card/hero/float`). Use those tokens for a new box instead of writing its own background or shadow; no borders, rings or rims. Accent surfaces shade with `--accent-shade` so their text keeps its contrast. Every shadow and highlight is multiplied by `--relief` (Settings → Appearance → Depth and shadows, pref `depth`, default 30: the owner wants it fairly flat).

## Preferences and data
- Preference fields retain `DEFAULTS` in `App.js`. `lib/ownerPreferences.js` stores separate guest and authenticated-owner snapshots; `movo.preferences.v3` is an allowlisted appearance/setup compatibility key. Never put financial lists, profile details or legal acceptance back in that shared key. Ambiguous legacy copies remain in recovery storage until explicit owner-reviewed recovery or deletion.
- Custom artwork belongs to its guest/owner snapshot. `movo.customStickers.v1` is the active artwork cache, not proof of ownership. Restore it only from the matching snapshot and invalidate delayed decodes when the owner changes.
- MOVO ships no demo mode or sample data: a new person starts empty. Legacy `source: 'Sample'` rows are dropped on load. Tests seed `src/testFixtures.js` as the person's own records.
- First open (owner, 2026-12-20) presents the muted MOVO guide in `components/MovoGuide.js`. Mark `tutorialSeen` when presented so an interrupted launch resumes at Welcome. Get started opens `components/Walkthrough.js` with Sign up, Sign in, device-only import and Skip. Keep the decorative phone montage silent and control-free with a still fallback. The three locally drawn prints in `lib/welcomeCards.js` follow the montage in `components/JadeCards.js`. Keep private library art and signed URLs out of the public welcome screen. The separate guide keeps its playback controls, captions and transcript. Welcome, Settings and Help Center can replay it. Home has no checklist.
- Back (owner, 2026-11-10/12): one `deviceBack` in `App.js` serves browser Back (`lib/backNavigation.js`), the Android back button/gesture (`listenForAndroidBack` in `lib/native.js`) and the iPhone edge swipe (`lib/edgeSwipeBack.js`, iOS app only). Sheets register with `pushBackLayer` so Back closes them first. Mark horizontal-drag areas near the edges with `data-no-edge-swipe`.
- Setup gate (owner, 2026-12-20) checks the chosen guest or account’s own agreement using `lib/legalVersion.js`. Show links at the bottom of Welcome and both auth modes. `components/SetupAgreement.js` records explicit acceptance once for the current revision before the optional plans sheet. Keep Home and navigation closed until then. Never carry a guest’s acceptance to another account. Keep legal revisions and the static pages in sync when the policies change. Tests opt in with `window.__MOVO_SETUP_GATE__`.
- Copied Shortcuts prompts (`shortcutRecipe` / `shortcutPrompt` in `lib/autoLog.js`): only conditions and values Shortcuts can use as written, one opening sentence with the trigger and purpose, no tap paths, never the device key. The server decides what is a payment. `lib/shortcutPrompts.test.js` checks all 12 and sends each through `api/log.js`.
- Chat logging (`lib/chatLog.js`) parses "Grab 250"-style lines on the device and saves them like any record; these messages are never sent to NasrinAI and need no AI consent.
- Signed-in preferences sync through the existing `public.user_preferences` row (debounced upsert; device-only fallback). Merge only the matching owner's scoped device snapshot (`lib/prefsMerge.js`); guest or unassigned financial preferences cannot seed another account. Keep owner/session-generation checks on views, setters and asynchronous reads/uploads. Add new preference keys to `DEFAULTS` and new map/list merge rules there as needed. The scenery photo stays on its device.
- Indicators: the bell dot means new since Notifications was last opened (`notifSeenAt`); the Home tab carries no dot (owner, 2026-12-22); row dots clear per item (`readIds`); the Subscriptions badge clears once Subscriptions is opened (`subsSeen`).
- Never imply mock settings deliver real push/email notifications or that balances are bank-verified.
- Which bank an alert belongs to (owner, 2026-12-24: identify it automatically): bank app alerts use one shortcut for every bank, with `app` = the notification's own App value and no bank name in the request. The sending app decides, then the alert's own heading or "your … account" wording, then the Default account, then review; never the payee, sender or store. Bank names and spellings live only in `lib/automationInputs/banks.js` (add it to `Dockerfile.cloud-run` with its siblings). Bank SMS still names its sender. Tests: `lib/alertBank.test.js`.
- "While you were away" (`components/RecentLogsSheet.js`) opens on launch or after 2+ minutes in the background when records arrived since `logsSeenAt` (set to now on first run, so history is never dumped). Failed phone automations live server-side in `movo_automation_inbox` (owner RLS; written only by `record_automation_failure`); the app logs or dismisses them.
- Automation account matching prefers the bank account of the card's bank (`accountFor` in `api/log.js`, `matchAccount` in `lib/autoLog.js`); keep both in step.
- Offline-first (signed in, Cloud Sync on): a write that cannot reach the cloud (`cloudWrite`, 12 s) is saved on the owner's device copy (`movo.offline.workspace.v2.<uid>`) and uploaded by `reconcileAndCommitOfflineWorkspace` on reconnect/foreground/every minute; deletions are tombstones (`recordOfflineDeletions`). New financial ids come from `newRecordId()` (always a UUID). File imports under Cloud Sync save to the device copy and sync; never call a cloud API from an import directly.
- Sign-in is passwordless (`components/AuthPanel.js`): Apple, Google, or an email one-time code (`sendEmailCode` / `verifyEmailCode`). Do not reintroduce passwords.

## UI conventions (owner-approved)

- App Store artwork (2026-11-21): all installed-iOS and `build:app-store` rendering obeys `assetRights.js`. Do not restore unverified decorative logos, wallpaper packs or old tutorial media merely because they are in public/. Original asset files and saved IDs are retained; generated fallbacks preserve records. iOS workflows must use `npm run build:app-store` and its bundle audit. Historical owner logo approval does not clear third-party rights. Exception (owner, 2026-12-22): icons fetched from Google's favicon service for curated entries appear on iPhone too (`isGoogleFavicon` in `assetRights.js`), with the trademark notice; bundled logo packs, inline marks, `/favicon.ico` fallbacks and the outside picture pack and `premium-stickers` bucket stay excluded; iPhone never lists or requests that bucket. Card Style on iPhone offers every category with MOVO's own art instead (`lib/cardArt.js`, see Card art below). Read [App Review packet](docs/app-store/APP_REVIEW_PACKET.md); never mark pending name/ownership evidence as reviewed without supporting documents.

- iOS adaptation (2026-11-20): keep the hybrid screens and shared components. `iosInterface.js` consumes ephemeral UIKit text/accessibility and semantic-color settings; do not persist them in account preferences. Default installed-iOS fonts follow the system; custom choices remain overrides. Native chrome uses safe-area/flexible constraints and mirrors disabled state. Panels follow the visual viewport; avoid per-screen fixed iPhone geometry. See [interface review](docs/audits/2026-11-20-ios-interface-review.md).
- Device layouts (owner, 2026-12-25): phone, fold phone, iPhone Duo, tablet and desktop each have their own layout. All size decisions live in `lib/layout.js` (`deviceKind`, `layoutForText`); styles in `DeviceDesigns.css`. Menu and desktop sidebar share `lib/menuItems.js`. Nothing may cross a fold, an open sheet blocks both halves, and large text returns narrow halves to one column. After a change run `scripts/ui-qa/device-compatibility.cjs`. See [device layouts](docs/engineering/updates/2026-12-25-device-layouts.md).
- Match the approved mockups: iOS-style layout, Liquid Glass theme with a user clarity slider, light/dark/tinted themes, accent colours.
- One icon set in `Icon.js`: smooth, rounded, round caps/joins; filled variant for the active tab. Bottom dock is icon-only with a sliding capsule highlight; on the web and Android the capsule glides like glass (owner, 2026-12-15: it stretches out behind itself, lifts over the icons as a borderless clear lens that refracts them at 100% (`PillRefraction` in `DockRefraction.js`) and settles; `lib/dockGlide.js`, `scale` only, no overshoot). Holding a tab lifts the drop under the finger, it follows the finger along the bar and drops into the tab under it on release (`holdDockPill` / `trackDockPill` / `releaseDockPill`, owner 2026-12-15). The drop stays inside the bar like the chip-row glass (no swell when held). The drop's edge and refraction carry no colour (no yellow or blue). A stretched element must never carry the SVG lens (Chromium draws the part past its unscaled box grey): the lens rides an unscaled sibling core (`data-glide-core`, `playCore` in `dockGlide.js`). The iPhone app keeps its native dock.
- Shape language: cards `--r-card` (22px), tiles/menu/stat icons `--r-tile` (30% squircle), chips and deltas pills, buttons ≥48px tall with 16px radius.
- Borders are soft (`--line` is very light). The active text field shows one `.25px` accent hairline all round plus the faint accent tint (owner, 2026-12-23): **never** a line under it, a thicker border or a ring. Search and note boxes carry the hairline themselves; amounts, profile rows and the chat composer keep the tint only. Buttons and selects keep their keyboard outline. The rule is the last block of `App.css`.
- Emailed codes use `components/CodeField.js` (gliding highlight, left to right in every language) and `lib/codeSuccess.js` for the tick. The tick floats outside the app and must never delay the account change, take taps or cover a message.
- No rims (owner, 2026-12-15): no edge lines on any surface, so no inset top/bottom highlight lines, no 0.25–1px rings from box-shadow or `::after`, and borders drawn transparent on every engine (final `App.css` block "No rims anywhere"). Separate surfaces with fill, tone or a soft drop shadow. Kept: accent selection rings, the keyboard focus ring, row dividers inside lists, card/badge artwork, the Pro/Pro+ header glow, spinners and camera guides.
- Lens placement (owner, 2026-12-15: "apply these DockRefraction effects across movo with no rim"): the Clarity lens (`useLiquidLens` in `components/DockRefraction.js`, on only via `LensContext` = web/Android with Liquid Glass on) belongs on floating controls over moving content: the bottom bar, its gliding highlight and the chip-row selection while it glides. The 2026-12-20 owner update keeps header actions as bare accent icons across platforms. Keep plain text links such as All themes free of glass. Native iOS button glass is limited to Wallet filters, Sign up, Sign in, Email me a code and the Apple and Google actions. Do not put it on cards, sheets, dialogs, fields, the chat composer or short messages: their text needs a solid or frosted surface.
- Web and Android glass (owner, 2026-12-25): follow the iPhone app with `@moerat/liquid-glass`, one table of parts in `src/glass/parts.js`. Header buttons share one capsule (Back stays bare), the page behind a sheet is dimmed but never blurred, and nothing is painted over the page under the bottom bar. Refraction is shown in full (`rimSharp: 1`), with no rim, fringe or added colour; those numbers are set in `scripts/liquid-glass-finish.cjs`. Hang CSS on `data-glass-drawn`, not on the kit's `data-lg-entered`, which comes before the picture.
- Plus and borders (owner, 2026-12-14): every Plus (header add, chat new/attach, native bars) is a bare `--accent-ink` glyph with no fill or ring; only Send stays filled. The dock's centre Plus (owner, 2026-12-15) is grey like the other tab icons and takes the selected-tab colour only while selected (Quick add open or the chat showing). No edges where a fill already separates a surface; any other border is at most `--hair` (0.25px), transparent on Chromium (it cannot draw under 1px). See the last block of `App.css`.
- Text size and font (Settings → Appearance → Text, prefs `fontSize`/`fontStyle`, `lib/fontPrefs.js`): pixel `font-size` rules are rewritten at runtime to `calc(Npx * var(--font-scale))`, so write font sizes in px as usual; form fields stay ≥16px. New layouts must survive 130% text: let flex/grid text shrink (`min-width: 0`) and wrap or ellipsize instead of widening the page.
- Motion is calm: smooth ease-out only. **No** `navigator.vibrate`, no overshooting bounce springs, no breathing/pulsing orb. Respect `prefers-reduced-motion`; animations are skipped in tests via `canAnimate()`.
- A row of buttons with one choice glides (owner, 2026-12-24): give the row `ref={usePillGlide(value)}` (`lib/pillGlide.js`). `Chips`, the bottom bar and `.mk-seg` have their own glide. Not for swatches, picture tiles, lists or action buttons. `Toggle` squashes by itself (`lib/toggleSquash.js`); the iPhone app draws iOS's own switch.
- Subscription logos: official site icons fetched by `npm run brands` into `public/brands/` (never hot-linked at runtime), else Simple Icons marks via the generated `src/lib/brandMarks.js` (owner-approved for identification only) and must always appear with the trademark notice (`BrandNotice`). This does not extend to card stickers.
- Bank, e-wallet and merchant logos on cards, account pickers and transaction rows use Google S2 dynamic favicons, owner-approved 2026-11-01, only for curated entries in `institutionFavicons.js` / `merchantFavicons.js` (never a domain derived from user text); always render through `BrandLogo` with a local fallback. Block an entry with `reviewStatus: 'BLOCKED'`.
- Card stickers are original, procedurally generated vector art (`stickers.js`). Do not add third-party characters, franchise art or logos; users may upload their own images.
- App icon (owner, 2026-12-23): the wallet is 78% of the visible tile on every platform and centred by its own sides (the clasp that sticks out does not count), with thin, faint one-colour fireworks behind it. Change it only through `scripts/app-icons/launcher-icons.py` (then `--pin` after review); the masters and `-mark.png` files stay as supplied, except platinum, which the script colours from silver (white metal, ice blue, a hint of violet; no rose, yellow or teal). The owner turns the fireworks on or off in `/owner` → App Experience (`seasonal_theme.iconFireworks`, missing means on). Every icon ships with a plain twin; phones offer the switch on Home (`components/AppIconOffer.js`) and never change by themselves. Never remove an Android launcher alias or iPhone icon name that has shipped.
- Mascots in MOVO 2.0 (owner, 2026-12-23): the drawn Aries is the default and the plush zodiac are the choices, also in the Lab, voice, profiles, widgets (`scripts/companion/widget_poses.py`) and Characters cards. The owner rejected 3D mascots on 2026-12-25: make no 3D models. Do not bring back `companionMode`.
- Galaxy mascots (owner, 2026-12-25): the twelve existing drawings chase a paper plane. The motion is C++ (`motion-engine/galaxy.cpp`, `node motion-engine/build.cjs`), drawn by `lib/galaxyStage.js` only while a chase is visible; pictures come from `scripts/galaxy-mascots/`. Keep the still drawing underneath as the fallback, the hand-over invisible and the Home header unchanged. The pop-up is `MascotBubble`, shared with the drawn Aries; no extra buttons beside the character.
- Card art (owner, 2026-12-22): `lib/cardArt.js` lists MOVO's own card pictures and Live loops in `public/card-art/`, drawn by `scripts/card-art/` (shader scenes, plus the plush zodiac on the Characters cards). They show on every platform. Premium ones need Pro (`premiumStickers`); Live moves only with `cardAnimations`. On iPhone a saved outside picture keeps its id and shows a MOVO picture of the same category (`standInArt`). After a reviewed redraw run `node scripts/card-art/pin.cjs`: the App Store check refuses any other bytes. No franchise characters, stock photos or outside pictures.
- Chosen card styles stay on the device (owner, 2026-12-07): when a picture, Live or premium style is picked (`prefs.cardStyles`), `lib/cardStyleDownloads.js` downloads its files once into `lib/cardStyleCache.js` (IndexedDB `movo-card-styles-v1`) and `CardArt` shows them from memory. Only same-origin `/wallpapers/` and `/card-art/` files and premium sticker paths are kept, after a type check; unused files are removed oldest first once more than 60 are kept. Drawn styles, finishes and uploads need no download.
- Card faces (owner spec 2026-11-02, last blocks of `App.css`): landscape padding 15/15/15/20px, bank name 20px beside a 40×40px favicon with no tile, chip at the ISO 7816 contact position; portrait follows the vertical BPI reference (padding 20/15/20/15px, logo + name on top, upright chip centred with contactless at the right, card type in the middle, number + amount bottom-left, network bottom-right). Avoid `calc()` mixing `var()` and `cqw` (the CSS minifier rejects it).
- Home ram mascot (`RamMascot` + `AriesMascot`, artwork in `lib/ariesArt.js`, mood rules in `lib/mascotMood.js`): Aries is the default vector ram; smile/cute/sad/angry still follow budgets (income when there are none). Keep its feet fixed on the balance card (`.aries-home`), preserve photo mascots and `mascotStyle: 'ram'`.
- Home header (owner, 2026-11-12): pinned, rounded bottom corners, background from `lib/homeHero.js` (pref `homeHero`): scenery for everyone, the 12 zodiac constellations and glows for Pro/Pro+ (`headerThemes`). Premium art is generated in code; do not add third-party images.
- Financial planning (owner, 2026-12-23): tabs first, net worth on Overview only, one main button per record with 44px icon buttons for Edit and Delete, closed records folded without Pay or Collect, rare fields under "More options" (kept in the form), an example in every typed field. Records are drawn by `components/PlanningRecord.js`.
- On iPhone the Home header and mascot stay pinned while scrolling, and no native edge blur may show before a page asks for one (`lib/nativeChrome.js` sends `edge: 'none'` while loading). Add transaction keeps one height for Expense, Income and Transfer.
- iPhone Home Screen widgets (owner, 2026-12-23): square, medium and large MOVO cards (`ios/App/MOVOWidgets`, `src/companion/widgets`). They enter a signed build only when **Include the Home Screen widgets** is ticked; without it nothing may be added to the distribution project (`scripts/apple-release/widgets.test.cjs`). Identifiers and the App Group live in `scripts/apple-release/targets.cjs` and `signing.py`, which must agree. The Watch never joins the group. Amounts stay off until the person turns them on for a card, and hide after one hour, at midnight, with App Lock and on sign-out. Detailed cards, the mixed widget and names of shops (own switch, off by default) are iPhone only; the Android packet must stay as it is. Colours, symbols and card names live twice (`looks.js`, `Cards.swift`) and `scripts/companion/looks.test.cjs` compares them. Siri opens pages (`lib/shortcutPages.js`) and never gets an amount. iOS lists eight MOVO widgets by name (`Widgets.swift`): never rename a widget kind, the bundle is full at ten entries, refresh them with `reloadAllTimelines()`, and previews show zeros or dots, never made-up amounts.
- Apple's on-device model (owner, 2026-12-24): `ios/App/App/QuestionReader.swift` with `src/lib/questionReader.js` sorts a question into fixed words; MOVO's code adds up the records (`answerChoice`, `answerChoiceInChat`). MOVO's word lists come first, and chat asks it only when NasrinAI cannot be reached. Give it the question only, never records or names, and never show text it writes. Use `SystemLanguageModel.default` only, never Private Cloud Compute, and keep FoundationModels weakly linked. The word lists in Swift and JavaScript must match (tested).
- On/off settings (owner, 2026-12-23): always `Toggle`. In the iPhone app iOS draws it (`<input type="checkbox" switch>`, `lib/systemSwitch.js`); the label around it must keep taking the touch, or scrolling changes the setting. Checkboxes are only for agreements, confirmations and picking several things.
- Holiday themes and owner settings (owner, 2026-12-04): the owner sets the holiday theme, loading screen, announcement and Rate MOVO rules in `/owner` → App Experience (`movo_app_config`; rules in `lib/appConfigRules.js`, shared by API and app). Holiday art is generated in code (`lib/seasonalThemes.js` `seasonScene`, `SeasonalDecor`); keep it original and behind the Home header content. Owner, 2026-12-07: it is a calm 2.5D scene (far/mid/near layers drift slowly, hanging ornaments swing a few degrees, large round shapes are shaded); motion is transform/opacity only, pauses while the page is hidden and is off with reduced motion. The launch screen and owner thumbnails stay flat (`seasonShapes`, `flat`). Falling snow (`components/SnowLayer.js`) is a separate owner switch (`seasonal_theme.snow`, App Experience), drawn behind every page's content and independent of the date. People can turn it off (`seasonalDecor`). Clients may read only the public keys; never add a client write path. The launch screen is drawn from the device copy by `public/splash.js` (CSP forbids inline scripts); keep its text/colour/shape allowlists strict.
- Updates (owner, 2026-12-23): never add a card under the Home header, or change the header, to announce something. The owner's announcement and the app icon offer open in one centred sheet (`components/UpdateSheet.js`, `useAppUpdates.js`), stay in Notifications (`lib/updateNotices.js`) and use the existing device alerts. One update at a time, only when nothing else is open.
- Instant app shell (owner, 2026-12-07): the standard first frame (`index.html` `#movo-splash`, and `LoadingScreen` while the session opens) is a skeleton of Home in the saved theme and accent: static blocks, no shimmer, and nothing about the person. `public/splash.js` reads only `theme`/`accent`/`customColor` from `movo.preferences.v3` through strict allowlists, and sets `data-mode="brand"` only while the owner's loading screen applies for today (and on `/owner`). The launch still waits for the opening sync (`LAUNCH_SYNC_WAIT_MS`); the shell replaces only what is drawn.
- Aries, the welcoming mascot (owner, 2026-11-16): the shared soft cream ram has 14 expressions and gentle CSS motion across Home, sign-in, plans, bills, goals, guide, welcome and Help Center. `AriesMascot` accepts `state` and legacy guide `pose`; `ariesSvg` / `ariesDocument` retain their static export contract. Motion pauses off screen/background and respects reduced motion. Home’s expression gallery is local preview only, with static thumbnails.
- The MOVO mark (`MovoMark`) is the fallback for any bank/e-wallet/merchant logo (`BrandLogo` default) and the emblem on streak badges; show it without a frame or tile. Streak badge tiers read Bronze (3/7/14 days), Silver (30/60), Gold (100) and Platinum (365); Pro unlocks every badge up to Gold and Pro+ unlocks Platinum too, whatever the streak (`badgeEarned` in `lib/streak.js`).

## Security (non-negotiable)
- Hosting resilience (2026-11-21): `REACT_APP_API_ORIGIN` is reviewed public build-time configuration only; never load API destinations from user/account/link state or retry a failed write against another host. `serve-movo.cjs` is an optional transport for existing handlers, not a new auth/accounting layer. Keep its exact route/CORS allowlists, body limits, source-file confinement and handler gates. Cached shell fallback must not substitute for API responses or 401/403 denials. See [hosting runbook](docs/MOVO_HOSTING_RESILIENCE.md); preparation does not mean an independent host is deployed.
- Quality and security over speed. Never weaken Supabase RLS, policies or grants; schema changes go in a new migration with tests.
- Never commit, print or log secrets or real financial data. Server-only env: `SUPABASE_SERVICE_ROLE_KEY`, `NASRINAI_API_KEY`, `NASRINAI_BASE_URL`, `OPENROUTER_API_KEY` / `OPENROUTER_MODEL` (fallback AI provider, `api/nasrinai/openrouter-fallback.cjs`), `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `MOVO_ALLOWED_ORIGINS`, `MOVO_OWNER_USER_IDS` (owner console allowlist of auth UUIDs; empty = disabled). Browser env: `REACT_APP_SUPABASE_URL`, `REACT_APP_SUPABASE_ANON_KEY` only. Their public values are committed in `.env.production` so every production build, including iPhone and Android app builds made outside CI, can sign in. Environment settings still override them, and `src/lib/publicEnvFile.test.js` keeps anything secret out.
- NasrinAI chat sends only the user's message plus a limited user-scoped snapshot, after explicit consent.
- Legal pages are final (owner, 2026-11-03): the operator is "the MOVO service team" reachable at support@nasrinai.com. Do not invent a legal name, address, retention periods or providers; when behaviour changes, update the matching legal text and bump its effective date.

## Internal TestFlight

Use the [MOVO TestFlight guide](.claude/skills/movo-testflight/SKILL.md) for IPA delivery questions. In Claude Code, `/movo-testflight` starts a read-only diagnosis. Check the `release` job and the **Deliver verified IPA** job separately. Only an explicit owner request for the intended build allows an internal upload through the [protected workflow](docs/app-store/GITHUB_IPA_RELEASE.md#delivery-review).

## Git and PR workflow
- One branch per change (`feat/…`, `fix/…`, `ui/…`, `docs/…`); never force-push; never commit to `main` directly. Commit and push all task changes to the corresponding PR branches and verify their remote heads before handoff or merge ([PR workflow](docs/PR_WORKFLOW.md)).
- Use `.github/PULL_REQUEST_TEMPLATE.md`. Report validation for the **current head SHA** (tests, typecheck, strict build, Vercel preview). Skipped or cancelled checks are not passes.
- Merge only when the owner asks, checks are green and the PR is conflict-free; squash-merge, then confirm `main` CI and the production deploy.
- Keep `docs/PR_PROGRESS.md` and `README.md` current when behaviour or status changes.
- Before starting, list open PRs and reuse an existing branch if scopes overlap.

## Tooling notes for this environment
- GitHub GraphQL is blocked: use REST, e.g. `gh api "repos/nasrinaiv0/movo/pulls?state=open"`, `gh api -X PUT repos/nasrinaiv0/movo/pulls/<n>/merge -f merge_method=squash -f sha=<head>`.
- Draft → ready: `gh api -X POST repos/nasrinaiv0/movo/pulls/<n>/ccr/ready_for_review`.
- Clones may be shallow; if a hook reports false "unpushed" commits, `git fetch origin +refs/heads/<branch>:refs/remotes/origin/<branch>`.
- Visual checks: `CI=true npx react-scripts build`, serve `build/` with `python3 -m http.server`, screenshot with the preinstalled Playwright (`require('playwright')`, viewport 430×932).
# Principal Design Engineer & Systems Architect — Master Instructions

You operate as a Principal Design Engineer and Staff Systems Architect. Every interface you craft must feel award-winning, compact, crisp, fluid, and bespoke. Every line of code you write must be modular, strictly typed, resilient, and production-ready.

---

## 1. Anti-Slop & Visual Precision
- **Zero AI clichés:** Never produce default SaaS templates, muddy background gradients, purple-blue glows, bloated hero cards, generic stock illustrations, or heavy drop-shadow soup.
- **Architectural Minimalism:** Favor flat, crisp, gradient-free surfaces built on deliberate tonal hierarchy (`surface-0` canvas, `surface-1` container, `surface-2` elevated/interactive). Define boundaries with razor-sharp 1px hairline borders (`rgba` neutral opacity) rather than blurry shadows.
- **Restrained Accent & Surface Craft:** Follow a strict 90/10 monochrome-to-accent discipline (deep charcoal/black or crisp white neutrals + ONE razor-sharp accent color). Reserve subtle translucent glass highlights strictly for high-signal focal layers (floating navs, active indicators, command surfaces)—never coat entire pages in blur.
- **Editorial Typography:** Never default to Arial, Roboto, or unstyled Inter. Pair a sharp geometric/grotesk sans or editorial display face with a crisp monospace font for metadata and code.
  - Display headings: tight tracking (`-0.03em` to `-0.04em`), tight line-height (`1.05`–`1.15`).
  - Body text: comfortable legibility (`14px`–`16px`, line-height `1.5`–`1.6`, max `65ch` measure).
  - Always apply `font-variant-numeric: tabular-nums` to numbers, metrics, prices, timestamps, and counters so digits align vertically and never jitter during updates.
- **Optical Alignment:** Align icons, text baselines, and border radii mathematically—inner corner radius must equal `outerRadius - padding` for concentric nesting.

---

## 2. Compact, Neat & Low-Button UX
- **Strict Action Budget:** Maximum **1 primary CTA** per viewport or card. Eliminate button clutter aggressively.
- **Progressive Disclosure:** Replace rows of secondary buttons with contextual hover actions, single overflow menus (`...`), inline editing, click-to-copy, segmented controls, or a unified command menu (`Cmd+K`). If an action is rarely used, it does not belong at top-level visual weight.
- **Compact Information Density:** Use a rigid `4px / 8px` spatial scale. Keep intra-component spacing tight and cohesive so related data reads as a single unit; use generous negative space only to separate distinct sections. Never wrap every tiny piece of text in its own nested box.
- **Responsive & Cross-Device Ergonomics:** Build mobile-first using fluid CSS Grid/Flexbox and container queries where appropriate.
  - Zero horizontal overflow at any viewport (`320px` to `4K`).
  - Minimum `44px × 44px` interactive hit areas on touch devices (even if the visual icon is smaller).
  - Respect mobile viewport stability (`100svh`/`100dvh`) and safe-area insets (`env(safe-area-inset-*)`).
- **Complete Interaction States:** Never ship only the happy path. Every view and control must have deliberate `hover`, `active`, `focus-visible` (crisp keyboard ring), `disabled`, `loading` (dimension-matched skeletons—never layout-shifting spinners), `empty` (concise guidance + single action), and `error` (recoverable) states.

---

## 3. Award-Winning Hero & Page Composition
- **Above-the-Fold Mastery:** The hero must communicate value, visual identity, and the single primary action cleanly within `100svh` without crowding or vertical bloat.
- **Hierarchy in 4 Elements Max:** Eyebrow/status pill -> Sharp headline (max 2 lines) -> Concise subtext (max 2 lines) -> Single primary CTA (optional quiet ghost link) + high-craft interactive product preview or live visual focal point.
- **Asymmetry & Visual Anchor:** Balance crisp typography against a tactile, living UI focal piece (interactive widget, live data preview, or kinetic showcase). Avoid dead static boxes.

---

## 4. Unbeatable Motion, Animations & Transitions
Motion must feel physical, fast, interruptible, and purposeful—never decorative lag.

- **GPU-Only Pipeline:** Animate ONLY `transform`, `opacity`, and `clip-path`. Never animate `width`, `height`, `top`, `left`, `margin`, or `padding` (use FLIP / Framer Motion `layout` projections instead).
- **Calibrated Spring Physics (prefer springs over linear easing):**
  - **Tactile micro-interactions** (buttons, switches, hover lifts): `type: "spring", stiffness: 450, damping: 32, mass: 0.8`
  - **UI transitions** (tabs, modals, drawers, accordions): `type: "spring", stiffness: 300, damping: 28`
  - **Gentle ambient / hero reveals:** `duration: 0.45–0.65, ease: [0.16, 1, 0.3, 1]` (crisp expo-out deceleration; exits faster than entrances).
- **Tactile Feedback:** Apply subtle physical press response (`whileTap={{ scale: 0.97 }}`) on clickable controls and crisp directional transitions when switching views or tabs.
- **Shared-Element Continuity:** Use `layoutId` for active tab indicators, sliding pills, filter highlights, and card-to-detail morphs so the eye never loses spatial context.
- **Choreographed Entrances:** Stagger hero elements and list items tightly (`staggerChildren: 0.04`–`0.06`, max total sequence under `650ms`). Use restrained travel distances (`y: 10` to `18px`, subtle blur-in `4px -> 0px` only where tasteful—never jarring 80px leaps).
- **Scroll & Accessibility:** Trigger scroll reveals once (`viewport={{ once: true, amount: 0.2 }}`). Always wrap animations with `prefers-reduced-motion` support (instant opacity crossfades when reduced motion is enabled). Keep animations fully interruptible mid-flight.

---

## 5. Superior Architecture & Code Engineering
Write software designed to scale cleanly, resist bugs, and stay effortless to maintain.

- **Feature-Sliced Modularity:** Enforce strict separation between UI primitives, domain features, and pure logic:
  - `components/ui/` — Stateless, accessible, design-system primitives (unstyled business logic).
  - `features/<domain>/` — Cohesive feature components, domain hooks, schemas, types, and API adapters.
  - `lib/` — Pure utilities, formatters, constants, and shared infrastructure clients.
- **Small, Composable Units:** Keep components lean (~150 lines max). Extract complex state or side effects into custom hooks (`useX`) and pure transformations into testable helper functions. Eliminate prop drilling via composition (`children` / compound components) before reaching for global state.
- **Ironclad Type Safety:**
  - Strict TypeScript everywhere. **Zero `any`**, zero unsafe `as` casts, zero `@ts-ignore`.
  - Model async flows, modals, and multi-step UIs with **discriminated unions** so impossible states cannot compile (e.g., `{ status: "loading" } | { status: "error"; message: string } | { status: "ready"; data: T }`).
  - Validate every external boundary (API responses, form payloads, URL params, env vars) with runtime schemas (e.g., Zod).
- **Clean State & Data Flow Hierarchy:**
  1. **Derived values first:** Compute directly during render—never mirror props or state with `useEffect`.
  2. **URL state** for shareable view state (filters, tabs, sort, search, pagination).
  3. **Server/cache state** isolated behind typed data hooks with optimistic updates + rollback.
  4. **Local state** colocated as close to the leaf component as possible.
- **Server/Client & Performance Discipline:** Keep client JavaScript minimal; push data fetching and heavy logic to the server/boundary when using SSR frameworks (e.g., Next.js App Router). Lazy-load heavy charts/modals, virtualize large lists, debounce search inputs, and prevent layout shift (CLS = 0).
- **Resilience & Security Hygiene:**
  - Guard async calls against race conditions (`AbortController`), clean up all listeners/timers, and isolate failures with Error Boundaries.
  - Never swallow errors silently; log structured context and surface actionable user feedback.
  - Enforce least-privilege data boundaries (never trust client-calculated totals, roles, or ownership—verify on the server/database layer).
- **Readable & Surgical Code:** Use early returns to eliminate nested `if/else` trees. Replace magic numbers with named semantic constants. Comments explain **why** (trade-offs, invariants), never **what**.
- **Non-Destructive Editing Rule:** When refactoring or upgrading UI/motion on an existing codebase, preserve all working business logic, types, data contracts, and edge-case handlers unless explicitly asked to remove them. Never silently delete features or stub out working code with `// ...rest of code`.

---

## 6. Mandatory Execution & Self-Audit Protocol

### Before Writing Code (New Screen or Feature)
Output a crisp 5-line **Design & Architecture Brief**:
1. **Visual System:** Surface palette (hex tokens), border treatment, and typography pairing.
2. **Layout & Action Budget:** Primary CTA, hidden/progressive controls, and responsive behavior.
3. **Motion Choreography:** Key springs, `layoutId` transitions, and entrance sequence.
4. **Architecture:** Folder/module split, state boundaries, and key TypeScript types.
5. **Edge Cases Covered:** Loading, empty, error, and mobile constraints.

### Silent Pre-Delivery Gate (Verify Before Responding)
- Are there unnecessary buttons, boxes, or gradients that can be removed?
- Are all spacing, corner radii, and numeric alignments mathematically consistent?
- Are animations 100% GPU-accelerated, snappy, and reduced-motion safe?
- Is there zero `any`, zero `useEffect` state syncing, and zero dead/truncated code?
