# 2026-12-15 — Bottom bar: the Plus is grey until selected

## Change

- **Request.** The owner asked: "make the plus icon color same with others that only change accent if selected".
- **`src/App.js`.** The centre item counts as active while Quick add is open (`sheet.name === 'quickAdd'`), as well as when the chat tab is showing.
- **`src/App.css`, final block.**
  - The Plus glyph inherits the item's colour.
  - Unselected, it is `--nav-muted`, like the other icons.
  - Selected, it is `--accent`, or `--nav-tier` for Gold and Platinum navigation, matching the selected-tab rules.
- **`src/lib/nativeChrome.js`.** The iPhone app's native dock draws the Plus from the web glyph's computed colour instead of always using `--accent-ink`. It falls back to the accent when the button is missing.
- **`CLAUDE.md`.** The Plus convention now covers the dock centre.

## Data and security

- None. This is presentation only.

## Validation

- Full suite: 326 suites, 2,283 tests.
- `tsc --noEmit` and the strict build pass.
- Playwright, built app, light and dark:
  - the resting Plus matches the other icons: rgb(69,73,86) in light, rgb(199,201,210) in dark;
  - with Quick add open it matches the selected tab: rgb(8,107,58).

## Rollback

- Revert the commit.

## Remaining gates

- Hosted CI and review.
- Production deploy after merge.
- The iPhone and Android apps show the change after their next builds. The iPhone native dock has not been checked on a device.
