# Owner console studio (2026-12-04)

Owner request: make the owner page outstanding (UI, UX, functions, settings), let analytics and app changes be made in the owner page instead of in code (especially access, reviews and downloads), and let the owner switch the theme for seasonal holidays.

![Holiday themes on Home (left) and the owner console's App Experience and Downloads & Reviews (synthetic data)](2026-12-04-owner-console-studio.png)

## What changed

### App Experience (new module) — live in every app without a release
- **Holiday theme** (`seasonal_theme`): Off, Holiday calendar (MOVO switches by itself on the holidays the owner ticks: Christmas, New Year, Lunar New Year, Valentine's Day, Eid al-Fitr, Halloween, Diwali), or Choose a theme, each with optional start/end dates (e.g. Christmas from 1 September for the Philippine "ber months"). Live preview of every theme and the upcoming calendar.
  - App side: `lib/seasonalThemes.js` decides the season; `components/SeasonalDecor.js` draws original vector decorations (generated in code, no image files, no third-party art) behind the Home header and replaces the time greeting with the holiday greeting (12 languages). Decorations fade in once; no looping motion. People can turn them off in Settings → Appearance → Holiday themes (pref `seasonalDecor`, in `DEFAULTS`).
  - Moving holidays use the commonly published dates for 2026–2031; outside those years they never show by guesswork. Eid follows moon sighting, so the owner can set exact dates.
- **Loading screen** (`loading_screen`, added on the owner's follow-up request "loading screen that can be updated anytime"): switch a custom launch screen on, set its name line (24 characters) and tagline (80), pick one of seven colour sets (follow the device's light/dark, Mint, Midnight, Sunrise, Ocean, Rose, Black and gold), optionally add the live holiday theme's decorations, and limit it to dates. The editor shows a phone-shaped preview and can preview any holiday's decoration.
  - The first frame of a launch appears before MOVO's code loads, so the app saves a ready-to-draw copy (`movo.splash.v1`, `lib/loadingScreen.js`) whenever it reads the settings; `public/splash.js` (a same-origin file because the Content Security Policy forbids inline scripts) applies it at the next launch. The copy holds only the owner's public settings and code-generated shapes, plus which decoration belongs to each of the next 21 days, so holidays start and end on time offline. The script writes text with `textContent`, accepts only `#rrggbb` colours, four SVG shape tags and an attribute/value allowlist; anything else leaves the standard screen. It does nothing on `/owner`.
  - The in-app loading screen shown while the session opens (`components/LoadingScreen.js`) uses the same settings. Switching the setting off removes the saved copy, so the next launch is standard again. A person who turned holiday decorations off sees no holiday art here either.
  - The phone apps' native launch image (before the web view starts) is part of the app binary and still needs a release to change.

  ![Loading screens: standard, Midnight with Christmas, Mint with Lunar New Year, device dark with Eid, Black and gold with New Year; below, the owner editor (synthetic data)](2026-12-04-owner-loading-screen.png)

: title, message, style and dates, with a preview. Shown exactly as written (owner text is not machine-translated), as plain text with `dir="auto"`. Dismissal is remembered on the device per saved version; a new save shows it again.
- **Rate MOVO request** (`review_prompt`): switch off or change the rules in `lib/reviewPrompt.js` within the stores' limits (at most 3 a year, at least 30 days apart).
- Saves are conflict-checked: if another owner changed the setting meanwhile, nothing is overwritten (HTTP 409) and the latest version is reloaded.

### Downloads & Reviews (new module)
App Store Connect and Google Play Console do not share figures with MOVO's servers, so the owner records totals (downloads, average rating, number of ratings, written reviews, note) per store and date. The console shows the latest figures with the change since the previous entry, a trend chart per figure, the full history (edit = replace that store/date, delete), and links to both store consoles. Every figure is labelled owner-entered; nothing is fetched, estimated or filled in. Connecting the store APIs needs their credentials (App Store Connect API key, Play Developer Reporting service account) and is a separate change.

### Access, navigation and settings
- **Users & Access**: search every account by part of an email (or a full user ID) through the Auth admin API with the server-only key — no longer limited to the 50 users on the current page. Results show the effective plan; emails stay masked.
- **Grants**: 180-day option and custom length (1–366 days, the database limit).
- **Navigation**: modules grouped (Insights, People & access, Revenue, App, Operations, Settings) with a "Jump to" search (`/` focuses it, Enter opens the first match). "Announcements" (a task board) is renamed Release Planning to avoid confusion with the new Home announcement.
- **Owner Settings**: choose which Overview cards show and their order (key figures, daily activity, plan mix, weekly sign-ups, capture channels, downloads & reviews), the page the console opens on, and automatic refresh (off, 1, 5, 15 minutes; only while visible). Stored under the owner-only key `owner_dashboard`.

## Data and security
- Migration `20261204090000_owner_app_studio.sql` (**not applied to production**; apply only on the owner's request):
  - `movo_app_config(key, value, updated_at, updated_by)`: keys limited by CHECK; RLS on; `anon`/`authenticated` get column-level SELECT on `key, value, updated_at` and a policy that exposes only `seasonal_theme`, `announcement`, `review_prompt`, `loading_screen`. `owner_dashboard` and `updated_by` are never visible to clients. No client writes.
  - `movo_owner_store_metrics`: service role only; one row per store and day.
  - `movo_owner_config_set`, `movo_owner_store_metric_save`, `movo_owner_store_metric_delete`: `security invoker`, `search_path = ''`, explicit service-role check, EXECUTE revoked from `public/anon/authenticated`, every change written to the immutable `movo_owner_audit_log` (new actions `config_update`, `store_metric_save`, `store_metric_delete`).
- The owner API (`api/owner`, `api/lib/ownerStudio.js`) keeps the existing allowlist + signature + MFA (aal2) gate; values are validated by the shared `src/lib/appConfigRules.js` before saving, and again by the app after reading, so a malformed row falls back to defaults.
- The app reads the public settings directly from Supabase with the public key after first paint (and on return, at most every 15 minutes) and caches only those public settings (`movo.appConfig.v1`). No personal data is sent or stored. Before the migration is applied, the read fails quietly and nothing changes.

## Validation
- Jest: new `appConfigRules`, `seasonalThemes`, `appConfig`, `loadingScreen` (including `public/splash.js` run in jsdom against hostile copies), review-rule, owner API and owner studio component tests; full suite, `tsc --noEmit` and the strict CRA build.
- PostgreSQL 16 locally (bootstrap + every migration except the PG17-only `20261203000000` ACL step): `owner_app_studio.test.sql` (public-key-only reads for `anon` and `authenticated`, no `updated_by`, no writes or deletes, no store figures, no owner RPCs, conflict-checked saves, audit rows, rating bounds), plus `release_fk_covering_indexes`, `owner_account_deletion_fks`, `database_final_hardening` and `security_definer_tenant_isolation`.
- Owner console UI check (`scripts/ui-qa/owner-console.cjs`, fictitious session, intercepted API) at 390/768/1440px: Overview, user grant guard, support form, App Experience theme preview, loading screen editor, Downloads & Reviews change since last entry, Owner Settings; no horizontal overflow or JavaScript errors. Home screenshots of all seven themes with the decorations clear of the header buttons. First-frame launch screen (`public/splash.js` with the app bundle blocked) for five saved owner screens.
- CI scripts: `scripts/test-finance-rpc-isolation-local.py` applies the migration as the last pending step and runs the new test; `scripts/test-client-acl-chronological.py` replays migrations after the ACL candidate once its exact catalog checks pass.

## CI follow-up (2026-12-03)
- `scripts/ui-qa/recognition.cjs` (launch recognition visual acceptance) measured the close control and the recognition card as soon as the dialog appeared. On a slow runner it sometimes measured a half-drawn card and reported "Close control must not overlap recognition card", although the same head passed on re-run and locally. The test now waits for running animations to finish and for two identical layout frames before measuring; the assertion itself is unchanged.
- `build-ios` on `93ce78c6` failed once ("Guest navigation did not become ready") and passed on its one re-run with no code change; earlier failures on this branch and on `main` were the simulator deep-link timeout. No iOS change was made.

## Production (2026-12-04)

Merged as #375 (squash 67772471). The owner then asked for the migration to be applied to production. `20261204090000_owner_app_studio` was applied, and its version recorded as `20261204090000`.

What was checked there:
- **Before applying:**
  - Both required migrations were already applied.
  - The existing audit constraint allowed only `grant`, `revoke`, `work_create` and `work_update`, and every existing row was `grant`. The new constraint is a superset of that list.
  - `service_role` can read `auth.users.id`, the only column the new functions read.
- **After applying:**
  - Row-level security is on for both tables.
  - Anon and signed-in users cannot insert or update, cannot read `updated_by`, and cannot read `movo_owner_store_metrics`.
  - They cannot run `movo_owner_config_set` or `movo_owner_store_metric_save`; `service_role` can.
  - The read policy covers only the four public keys.
  - The owner's first saves from the console appear in the audit log as `config_update`.

