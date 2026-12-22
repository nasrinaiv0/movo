# iPhone Duo layout (2026-12-22)

Branch `claude/iphone-duo-1797896856318`. No pull request. Follows the approved design A in the [spec](../../superpowers/specs/2026-12-21-iphone-duo-design.md) and the [plan](../../superpowers/plans/2026-12-22-iphone-duo.md).

## What changed

- **Bars:** the iOS host reports where UIKit wants bars: left, right or, for an open Duo held upright, the bottom. The tab bar sits in UIKit's own bar region. The side is physical and does not follow MOVO's language.
- **Open:** Transactions and Wallet show the selected record beside the list. Menu and Settings stay beside the page they open. The columns meet at the middle of the display, where it folds. The native top bar covers only the page's half.
- **Closing or opening the phone:** the record keeps the same element, so its scroll position and typed text stay. Closed, it is the usual sheet. An edit form still opens over both columns and returns to its record.
- **Half-folded like a book:** the four list screens keep their columns, and sheets stay within one half. Home and NasrinAI keep the existing layout: page in one half, tabs in the other.

Everything depends on a signal that only an iPhone Duo host sends (`windowBars`). Without it, iPhone, iPad, Android and web keep their layout. `src/AppDuo.test.js` checks that at phone, tablet and desktop widths.

Not changed: financial records, accounting, navigation routes, database, permissions.

## Not done or not proven

- Page buttons above the tabs, and sheet buttons at the side, while the phone is closed.
- No real iPhone Duo was used. Xcode 27.2 has no documented way to fold the simulator, so closed and half-folded are checked only in a browser and in unit tests.
- New translations are AI drafts and need native review.

## Rollback

Revert the branch's commits. No data or migration is involved.
