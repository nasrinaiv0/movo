# React 19 and liquid glass on the web and Android

Date: 2026-12-23 · Branch: `spike/liquid-glass-20261223` (local sample, not published) · Owner request: use `@moerat/liquid-glass` for the web and Android buttons and sheets, copy UIKit's behaviour, and upgrade MOVO for it.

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

## Checked

- Pictures of Home, Transactions, transaction detail, New account and Add transaction in light and dark, beside the present look.
- Every frame of a sheet opening, being dragged and closing. A closing sheet carries its own fill, so its glass cannot trail behind it.
- A press on a real button: it rises, follows, settles and leaves nothing behind. A focus change does not end it.

## Not checked yet

- Real phones. This computer draws WebGL in software, so frame rate, battery use and Safari on iPhone need a real device. While a sheet is dragged its glass was one frame behind here.
- The bottom bar's moving lens, chips, switches, sliders and menus still use MOVO's present code.
- Seasonal scenery and the animated mascot behind the glass.

## Rollback

Settings → Appearance → Glass turns the engine off for one person. Removing `<GlassLayer …>` from `src/App.js` turns it off for everyone and keeps React 19.
