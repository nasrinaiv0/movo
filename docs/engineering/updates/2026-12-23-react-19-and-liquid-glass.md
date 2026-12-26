# React 19 and liquid glass on the web and Android

Date: 2026-12-23 · Branch: `feat/liquid-glass-web-android-20261223` (local sample, not published) · Owner request: use `@moerat/liquid-glass` for the web and Android buttons and sheets, copy UIKit's behaviour, and upgrade MOVO for it.

## Design and architecture brief

1. **Look:** the package's regular glass, tinted by MOVO's own Glass clarity values. No rims, outlines or colour fringes. Cards, rows, fields and bare header icons stay as they are.
2. **What is glass:** the bottom bar, sheets, a sheet's close button and a page's primary action. Buttons inside a sheet keep their fill, because glass on glass hides them.
3. **Motion:** a held button rises by 4%, follows the finger a little and settles without overshooting. With reduced motion it stays still.
4. **Structure:** `src/glass/engine.js` (loads the package on demand), `parts.js` (the table of parts), `layer.js` (attaches and removes glass, press), `GlassLayer.js` (mounts it in the app shell), `Glass.css`.
5. **Edges:** without WebGL2 in a worker, with Liquid Glass off, or on the iPhone app, the present look is untouched and the engine is never downloaded.

## What changed

- React and React DOM 18 → 19.3.1, with their types. Six tests import `act` from `react`, where React 19 keeps it.
- `@moerat/liquid-glass` is pinned to exactly 0.1.0 (MIT, one maintainer, first published 2026-12-19, no dependencies and no install script). It draws on the device, and a search of its code found no network, storage or `eval` calls.
- `scripts/liquid-glass-finish.cjs` sets the package's edge light, outline, colour split and press overshoot to zero after every install. It compares each file with its known hash first, so another version stops the install.
- The first download grows by about 1.4 KB. The engine is a separate file, loaded only where it is used.

## iPhone behaviours added

- **Pull a sheet by its content** (web and Android, `src/lib/sheetPull.js`): once the content is at the top, pulling down moves the sheet and closes it past the same distance as the grabber. Content that is scrolled down scrolls first. A sheet with fields gives up to 64px and returns, so a stray pull cannot lose what was typed; its grabber and Close still dismiss it.
- **Pull the grabber up:** the sheet gives up to 18px and returns. The iPhone app keeps its present sheets.
- **Dropdowns open as a menu** (web and Android, `src/glass/SelectMenu.js` and `menuModel.js`): a press on any plain `<select>` opens a glass menu that grows out of the field, with a tick on the current choice. One listener in the app shell covers every screen, so the fields themselves are unchanged: the `<select>` keeps its value, name, validation and change handler. Arrow keys, Home, End, typing a first letter, Enter, Escape and Back work; opening a focused field from the keyboard still uses the browser's own list. iPhone and iPad browsers keep Apple's menu.
- **The bottom bar's selection lifts into a lens while held** (web and Android, `src/glass/dockLens.js`): it follows the finger and enlarges the icon under it, then settles on the tab where the finger lifts. Letting go over the Plus opens its chooser and the selection goes back. `lib/dockGlide.js` still makes every decision; the engine only draws. The icons are drawn in the glass only while the bar is held, so at rest they are the page's own. A Gold or Platinum icon takes one plain tone of its foil while held, because the engine cannot draw patterns.
- **The bar at rest is the page's own.** Its selection and icons come from the page and move to the glass only while a finger holds the bar, so a slow phone can't show the wrong tab or lose an icon. The engine prepares its lens ahead of the first touch (about 80 ms here instead of 1.4 seconds).
- **Alerts** (log out, delete and other confirmations) are glass with rounder corners and capsule buttons, which also rise under the finger.
- **Switches and sliders:** while a finger is on it, the thumb grows and turns see-through over its own track, then closes to white. Plain CSS, because a canvas for every switch in Settings would cost far more than it shows.
- **The page behind a sheet is dimmed by a neutral filter** instead of a blue-grey colour. All glass shares one picture of the page, so the colour also tinted the bottom bar for a moment after a sheet closed.

Two older faults fixed on the way: an empty grey circle was drawn at the top right of Add Account, and its "Enter institution manually" link was too dim in dark mode.

## Checked

- Pictures of Home, Transactions, transaction detail, New account and Add transaction in light and dark, beside the present look.
- Every frame of a sheet opening, being dragged and closing. A closing sheet carries its own fill, so its glass cannot trail behind it.
- Real browser frames while a sheet opens and closes, in light and dark: the bar never goes missing, the closing sheet is solid from its first frame, and no grey gap shows before the glass appears in light. In dark a slight dip lasts about a tenth of a second here.
- Holding and sliding along the bar in light, dark, Arabic, Gold and Platinum, and letting go over the Plus.
- A press on a real button: it rises, follows, settles and leaves nothing behind. A focus change does not end it.

## Not checked yet

- Real phones. This computer draws WebGL in software, so frame rate, battery use and Safari on iPhone need a real device. While a sheet is dragged its glass was one frame behind here.
- Chips and the segmented control still use MOVO's present code.
- Seasonal scenery and the animated mascot behind the glass.

## Rollback

Settings → Appearance → Glass turns the engine off for one person. Removing `<GlassLayer …>` from `src/App.js` turns it off for everyone and keeps React 19.
