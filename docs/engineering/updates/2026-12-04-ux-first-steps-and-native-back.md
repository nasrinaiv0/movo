# 2026-12-04 — Clearer first steps, holiday art at any width, and a self-correcting iOS top bar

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

## iOS acceptance diagnostics (follow-up commit)

PR #378's iOS runs on 3e28604c:
- **First run:** the iPhone XCTest acceptance passed, including Settings → Appearance → Back. The job then failed at the iPad simulator smoke: `simctl launch` and `openurl` timed out, then `simctl list devices` timed out after 20 s.
- **Re-run:** about twenty CoreSimulator timeouts. XCTest then failed earlier, at "Guest navigation did not become ready", after the 180 s first-run budget. The failure screenshot is in an artifact this session cannot download, and the CI log starts 178 s into the test, so it does not show which first-run screen held the app.

`ios/App/UITests/MOVOAcceptance.swift` now prints, when that step fails:
- the full accessibility tree;
- a short first-run summary: app state, every Menu control (exists, enabled, hittable, frame), the texts and buttons the WebView exposes, and the native chrome buttons.

It prints only on failure; passing runs are unchanged. This does not change the test's checks or budget. The next failure will show whether a first-run screen (guide, plans, Terms) or the native dock held Menu.

## Remaining release gates

- iOS acceptance on CI must pass at the Appearance Back step. One run only shows that the failure did not recur, not that the race is gone.
- Check on a physical iPhone that Back stays on the native bar after Settings → Appearance.
