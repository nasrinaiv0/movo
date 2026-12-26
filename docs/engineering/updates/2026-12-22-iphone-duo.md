# iPhone Duo layout (2026-12-22)

Part of draft PR #504. First built on branch `claude/iphone-duo-1797896856318` (ac9e94b7) and added here as one commit. Follows the approved design A in the [spec](../../superpowers/specs/2026-12-21-iphone-duo-design.md) and the [plan](../../superpowers/plans/2026-12-22-iphone-duo.md).

## What changed

- **Bars:** the iOS host reports where UIKit wants bars: left, right or, for an open Duo held upright, the bottom. The tab bar sits in UIKit's own bar region. The side is physical and does not follow MOVO's language.
- **Open:** Transactions and Wallet show the selected record beside the list. Menu and Settings stay beside the page they open. The columns meet at the middle of the display, where it folds. The native top bar covers only the page's half.
- **Closing or opening the phone:** the record keeps the same element, so its scroll position and typed text stay. Closed, it is the usual sheet. An edit form still opens over both columns and returns to its record.
- **Half-folded like a book:** the four list screens keep their columns, and sheets stay within one half. Home and NasrinAI keep the existing layout: page in one half, tabs in the other.

Everything depends on a signal that only an iPhone Duo host sends (`windowBars`). Without it, iPhone, iPad, Android and web keep their layout. `src/AppDuo.test.js` checks that at phone, tablet and desktop widths.

Not changed: financial records, accounting, navigation routes, database, permissions.

## The closed phone

The first hosted Duo run ([51057378509](https://github.com/nasrinaiv0/movo/actions/runs/51057378509), `ac9e94b7`) measured the closed phone:

| | |
|---|---|
| Window | 466 × 678 pt, in every orientation the test asked for |
| Bar side | right; it stayed there in Arabic |
| UIKit's bar region | x 378–442, y 174–644, so it starts below the camera |
| Safe area | right 84, bottom 34. It already contains most of the bar region |

It showed one fault. The tabs were centred on the screen, not in that region, so the first one started at y 150, beside the camera. Now:

- **Tabs** stay inside the region and rest at its lower end. The closed phone shows the five tabs of every iPhone, with Quick add in the middle. The two extra items of the wide bar, Add transaction and Settings, stay reachable from Quick add and the page's Settings button.
- **Back and page buttons** sit in the same strip above the tabs. They are the header's own controls, moved, so VoiceOver finds each once. The title stays in the header. Seven tabs and three page buttons would need about 504 pt of the 470 available; five tabs need about 464.
- **Bottom sheets** reach under the strip and put Close, Back and Scan there, below the camera even when the sheet is tall. Centred dialogs keep their buttons.
- **Opened**, the page buttons return to the header.

The same run failed because its guest walk required an open phone while the simulator runs closed. The log cut off the assertion, so this is read from the recorded window size. The walk now has checks for each pose, failed assertions are repeated as an annotation, and the job fails if a side control leaves UIKit's region.

## With MOVO 2.0

- The new Menu items (Voice companion, Widget gallery, Money lab) open as sheets over the columns.
- A widget or Shortcut request waits for an open sheet, but not for a record that sits beside its list.
- An edit form over a column closes when a profile is locked, as on other devices.

## Review of the first version

- Choosing another account beside the list clears the last one's tab, QR preview and scheduled payments before anything is drawn.
- The columns lie under the app shell, so notices opened inside a page still cover the tab bar.
- On the simulator, every device's Debug build records its geometry, and the job fails if a device other than an iPhone Duo is given the Duo layout.

## Not done or not proven

- The first simulator run of the closed phone's new native code found misplaced buttons. [Fault and fix](2026-12-22-movo2-finish.md#closed-iphone-duo). A browser at the measured size showed the sheets, tabs and Quick add in English, Arabic, dark mode, 130% text and with the bar on either side.
- No real iPhone Duo was used. The simulator runs closed and Xcode 27.2 has no documented way to open it, so open and half-folded are checked only in a browser and in unit tests. A passing Duo run does not cover them.
- New translations are AI drafts and need native review.


## Rollback

Revert the iPhone Duo commits. No data or migration is involved.
