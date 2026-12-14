# 2026-12-14 — Quick Add without the circle

## Purpose and changes
Owner requested removal of the circular background around the center Plus. `src/App.js` uses a plain glyph wrapper in the phone dock; `src/App.css` retains the 40px wrapper and uses the theme's contrast-adjusted accent for the 27px glyph with no fill, border or shadow. `src/lib/nativeChrome.js` keeps 3x transparent artwork without a circle for Quick Add while preserving the original rail icon and native selection policy. Native Swift and Quick Add callbacks are unchanged.

## Validation
Added focused regression assertions to `src/App.test.js` and `src/lib/nativeChrome.test.js`: no orb wrapper, unchanged transaction and chat entry points, correct native glyph path, color and transparent artwork, unchanged wide rail behavior. Exact source edits are verified before publication; hosted tests and native compilation/device checks remain pending. No rendered application or physical-device test is claimed.

## Data, security and release
No change to user data, network, billing, permissions, entitlements, database, accessibility labels or navigation action. Existing touch targets, focus behavior and reduced-motion handling are retained. The ordered #435 → #440 → #441 merge chain completed during preparation; this is a separate PR based on the resulting main commit a2acdb7f2735c37d74dfe74b32119c8b70d754ff. No production promotion or merge to main.

## Rollback
Revert this targeted UI change and its corresponding test/document updates; preserve all prior Quick Add, plans, header and Wallet changes.
