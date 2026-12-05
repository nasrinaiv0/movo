# 2026-12-04 — Clearer first steps, calmer empty figures, holiday art at any width, and a self-correcting iOS top bar

## Purpose

The owner asked to "improve the overall UX of MOVO". I audited Home, Wallet, Transactions, Menu and NasrinAI in three setups:
- light and dark at 430 px;
- 320 px with 130 % text;
- a brand-new person with no records.

The audit was a Playwright script against the strict build. It checked overflow, hit areas and unnamed controls, and took screenshots. These are the fixes for the problems it confirmed.

Some findings were false positives: the small icons and links already have invisible 44 px hit areas (App.css, "Touch targets and overflow", 2026-11-09). There was no horizontal overflow and there were no console errors.

## Changes

1. **Empty lists offer the action they need** (`components/ui.js` `EmptyAction`).
   - **Home, Recent transactions:** "Add your first record from the Transactions tab" pointed somewhere else. It now reads "No transactions yet." with an **Add transaction** link that opens the same sheet as the Plus button.
   - **Wallet, Accounts:** "No bank, e-wallet or cash accounts yet." now offers **Add account**, the same picker as the header Plus.
   - **Wallet, Recent activity:** a new person saw a heading over an empty box; it now says "No transactions yet."
   - **Transactions:** a person with no records at all sees "No transactions yet" and the Add button. "Try another month or filter" now shows only when records exist but the filter hides them.
   - New strings: "No transactions yet" and "No transactions yet.", in all 12 languages.

2. **Holiday art no longer covers the greeting** (`App.css`, last block).
   - On a narrow phone or with large text, the Home header grows taller because its buttons wrap under the greeting. The art used a height-based `slice`, so it grew and pushed the baubles over "Merry Christmas" and behind the settings gear.
   - The art now scales with the header's width only, capped at the header's height. At normal sizes it looks as before.

   ![Before and after, 320 px at 130 % text](2026-12-04-ux-holiday-header.png)

3. **The iOS top bar corrects itself after a screen change** (`lib/nativeChrome.js`).
   - main's iOS acceptance run for ed65329d failed at the Appearance Back step. With the diagnostics from #377, the run showed the web view on Appearance while the native top bar still mirrored Menu (Search, Notifications, Settings, and no Back). A person could briefly have no Back button.
   - The mirror now sends each new screen once more 700 ms after it appears, even when its payload looks unchanged. It is a once-per-screen check, not a poll of the bridge.
   - This restores the bar whether an update was missed or lost on the bridge.

   ![Empty states after the change](2026-12-04-ux-empty-states.png)

## Tests

- `App.test.js`: a first visit shows the action each empty list needs:
  - Home's Add transaction opens the sheet;
  - Wallet offers Add account and an empty Recent activity line;
  - Transactions does not mention filters.
- `nativeChrome.test.js`: a new screen whose update was deduplicated is sent once more after `CONFIRM_MS`, and the same screen is not resent. The test fails without the fix.
- Full Jest suite (297 suites), `tsc --noEmit` and the strict build (`CI=true react-scripts build`).
- Playwright before/after screenshots at 320 px with 130 % text, and 430 px.

## Data and security

No data, storage, API, permission or preference changes. The new buttons open existing sheets. The iOS mirror sends the same payload it already sends, once more per screen.

## Rollback

Revert this commit: the empty states, the holiday art sizing and the native bar mirror return to their previous behaviour.

## Glass effect removed, calmer empty figures (follow-up commit)

The owner asked to remove the recently added glass effect and keep improving where MOVO is strongest.

- **Removed:** the WebGL welcome lens (`GlassLens.js`, `.css`, its test, its docs and screenshots) and the glass light block in `App.css` (rim, sheen, lower edge). Both were never merged.
  - The MOVO guide's welcome step shows its screenshot again.
  - `FeatureTour.js`, `FeatureTour.test.js`, `assetRights.test.js` and `README.md` are back to `main`.
  - The existing Liquid Glass setting and clarity slider are unchanged.
- **No comparison without anything to compare** (`lib/trend.js`): when a figure is zero this month and last month, there is no trend pill. Before, a new person saw "0% vs last month" on the balance and every tile.
  - This follows the existing rule that growth from nothing shows no percentage.
  - Transactions shows "No previous cycle" in that case.
  - A real "no change" between two non-zero months still shows its flat pill.
- **Empty figures are not warnings:** a zero in the Income, Expenses, Savings or Transfers tiles on Home and Transactions reads in muted ink, not red or green (`is-zero`). Figures with records keep their colours.

![Zero figures, Home and Transactions](2026-12-04-ux-calm-zero-figures.png)

Considered and left as is: on a 320 px phone at 130 % text, a transaction row ellipsizes long merchant names because the bold amount alone is about 116 px wide. It already shortens instead of widening the page, which is the project's rule. A real fix would mean redesigning the row.

Tests:
- `trend.test.js`: zero against zero gives no indicator.
- `App.test.js`:
  - a first visit shows no "vs last month" text and a muted zero Expenses tile;
  - with records, the Expenses tile keeps its colour.
- Full Jest suite (296 suites, 2014 tests), `tsc` and the strict build.

## iOS acceptance diagnostics (follow-up commit)

PR #378's iOS runs on 3e28604c:
- **First run:** the iPhone XCTest acceptance passed, including Settings → Appearance → Back. The job then failed at the iPad simulator smoke: `simctl launch` and `openurl` timed out, then `simctl list devices` timed out after 20 s.
- **Re-run:** about twenty CoreSimulator timeouts. XCTest then failed earlier, at "Guest navigation did not become ready", after the 180 s first-run budget. The failure screenshot is in an artifact this session cannot download, and the CI log starts 178 s into the test, so it does not show which first-run screen held the app.

`ios/App/UITests/MOVOAcceptance.swift` now prints, when that step fails:
- the full accessibility tree;
- a short first-run summary: app state, every Menu control (exists, enabled, hittable, frame), the texts and buttons the WebView exposes, and the native chrome buttons.

It prints only on failure; passing runs are unchanged. This does not change the test's checks or budget. The next failure will show whether a first-run screen (guide, plans, Terms) or the native dock held Menu.

## iOS top bar: one update at a time (follow-up commit)

The iPad acceptance run on b80c1235 failed with "Appearance Back control is not actionable". Its new summary showed the web view on Appearance while the native top bar still showed "Menu" with Search/Notifications/Settings and no Back, for more than 100 s. The re-send from `CONFIRM_MS` did not help, because no update reached the bridge at all.

### Root cause
`startNativeChrome` started a new update on every DOM change, about every 50 ms, and dropped any older update still drawing its icons. A page that keeps changing (live content, or artwork whose markup changes) on a slow simulator, where icon drawing takes longer than 50 ms, cancelled every update before it was sent. The bar stayed on the last screen that settled.

### Fix (`src/lib/nativeChrome.js`)
- Updates now run one at a time. A change during an update marks one more update, which runs as soon as the current one finishes and reads the latest page. Every started update is sent, so the bar trails the page by at most one update.
- A native call that never answers holds later updates only for `SYNC_DEADLINE_MS` (icon deadline + 3 s). Its late reply is ignored.
- Native code and the mirrored payload are unchanged.

### Tests (`nativeChrome.test.js`)
- "an update in flight always reaches the native bar, even while slow artwork keeps changing": icons take 100 ms to draw and change every 40 ms. Without the fix the bar stays on "Wallet"; with it, it shows Appearance with Back.
- "a native update that never answers holds the next one only until the deadline".
- Both fail without the fix. All earlier nativeChrome tests still pass.

## Remaining release gates

- iOS acceptance on CI must pass at the Appearance Back step. One run only shows that the failure did not recur, not that the race is gone.
- Check on a physical iPhone that Back stays on the native bar after Settings → Appearance.
