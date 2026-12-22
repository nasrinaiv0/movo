# iPhone Duo layout (2026-12-22)

Part of draft PR #504. First built on branch `claude/iphone-duo-1797896856318` (ac9e94b7) and added here as one commit. Follows the approved design A in the [spec](../../superpowers/specs/2026-12-21-iphone-duo-design.md) and the [plan](../../superpowers/plans/2026-12-22-iphone-duo.md).

## What changed

- **Bars:** the iOS host reports where UIKit wants bars: left, right or, for an open Duo held upright, the bottom. The tab bar sits in UIKit's own bar region. The side is physical and does not follow MOVO's language.
- **Open:** Transactions and Wallet show the selected record beside the list. Menu and Settings stay beside the page they open. The columns meet at the middle of the display, where it folds. The native top bar covers only the page's half.
- **Closing or opening the phone:** the record keeps the same element, so its scroll position and typed text stay. Closed, it is the usual sheet. An edit form still opens over both columns and returns to its record.
- **Half-folded like a book:** the four list screens keep their columns, and sheets stay within one half. Home and NasrinAI keep the existing layout: page in one half, tabs in the other.

Everything depends on a signal that only an iPhone Duo host sends (`windowBars`). Without it, iPhone, iPad, Android and web keep their layout. `src/AppDuo.test.js` checks that at phone, tablet and desktop widths.

Not changed: financial records, accounting, navigation routes, database, permissions.

## With MOVO 2.0

- The new Menu items (Voice companion, Widget gallery, Money lab) open as sheets over the columns.
- A widget or Shortcut request waits for an open sheet, but not for a record that sits beside its list.
- An edit form over a column closes when a profile is locked, as on other devices.

## Review of the first version

- Choosing another account beside the list clears the last one's tab, QR preview and scheduled payments before anything is drawn.
- The columns lie under the app shell, so notices opened inside a page still cover the tab bar.
- On the simulator, every device's Debug build records its geometry, and the job fails if a device other than an iPhone Duo is given the Duo layout.

## Not done or not proven

- Page buttons above the tabs, and sheet buttons at the side, while the phone is closed.
- No real iPhone Duo was used. Xcode 27.2 has no documented way to fold the simulator, so closed and half-folded are checked only in a browser and in unit tests.
- New translations are AI drafts and need native review.


## Rollback

Revert the single iPhone Duo commit. No data or migration is involved.
