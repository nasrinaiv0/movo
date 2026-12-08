# 2026-12-07 — Instant app shell (skeleton loading screen)

Owner request (2026-12-07): MOVO should open like a native app, straight into Home's layout with skeleton boxes, instead of a logo splash.

## What changed
- **`public/index.html`:** the first frame `#movo-splash` now contains a static skeleton of Home: header, balance card, three figures, a section title, two cards and the dock. The CSS sits in the same `<style>` block. While the owner's loading screen is off, the logo, name line and tagline are hidden and the skeleton shows instead. The blocks fade in once, with no shimmer loop or pulsing. Reduced motion turns the fade off.
- **`public/splash.js`:**
  - Before anything else, it paints the shell in the saved theme and accent. It reads only `theme`, `accent` and `customColor` from `movo.preferences.v3`, through allowlists: known theme names, known accent names, or a `#rrggbb` custom colour.
  - It sets `data-mode="brand"` only after the owner's loading-screen copy passes its date checks, and always on `/owner`. Everything else about the owner screen is unchanged.
- **`LoadingScreen`:** renders the same shell (`AppShellSkeleton`) when no owner screen applies, and keeps `role="status"` with the visually hidden status line.
- **`App.js`:** the index.html screen hands over to Home at once in shell mode. The 0.45 s minimum hold now applies only to the branded screen.

## Unchanged
- The launch gate is untouched. `authReady` and `LAUNCH_SYNC_WAIT_MS` (the owner's 2026-11-11 "launch waits for sync") still decide when Home appears; the shell changes only what is drawn while it waits.
- The shell contains no names, figures or records, so it cannot show another owner's or a guest's copy.
- **Owner loading screen:** while it is switched on for today (currently on for Christmas, 2026-12-03 to 2026-12-26), people see that branded screen, as before. Turning it off in Owner console → App experience shows the shell.
- **iPhone:** the native launch image (`LaunchScreen.storyboard`, `Splash`) is unchanged. It shows only until the web view paints.

## Validation
- `src/lib/loadingScreen.test.js` gains a new block of 3 tests:
  - the shell is the default;
  - theme and accent are applied, and unexpected values ignored;
  - brand mode switches only while the owner screen applies, and on `/owner`.
- `src/components/LoadingScreen.test.js` checks shell versus brand mode and that the shell has no text.
- Jest (all suites), typecheck and the strict build pass.
- Playwright first-frame screenshots, with the app bundle blocked so the shell stays on screen: light with the default accent, dark with yellow, and light with yellow on a dark-scheme device.

## Rollback
Revert the commit. The standard first frame returns to the logo splash.
