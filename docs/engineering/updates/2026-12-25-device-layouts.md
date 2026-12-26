# Four device layouts (2026-12-25)

Branch `ui/device-layouts-20261225`, on top of `ui/galaxy-chase-20261225`. Owner request of 25 December: a different layout for tablet, fold phone, iPhone Duo and desktop. Colours, type, cards, records and navigation targets stay the same.

## What changed

| Device | Layout |
| --- | --- |
| Desktop (1100px and wider) | A sidebar with every destination by name, a list with a details pane that stays open, and a three-column Home from 1360px. |
| Tablet (768px and wider) | An icon rail with list and details side by side. On an upright tablet, records slide in from the side instead. |
| Fold phone, open | The bottom bar stays. List and record take one half each, and Home has two columns. Half-folded like a book, nothing crosses the crease. |
| iPhone Duo | Keeps the bars Apple places. The second half shows a real record instead of an empty pane. |
| Phone | Unchanged. |

- `src/lib/layout.js` decides from the window, its fold and its bars: `deviceKind`, the column limits and `layoutForText`. With large text, halves that would break words become the phone's single column. A phone held sideways keeps chat and composer side by side, because there height is what runs out.
- New: `src/components/DesktopSidebar.js`, `src/components/StreakCard.js`, `src/lib/menuItems.js` (one list for Menu and sidebar) and `src/DeviceDesigns.css`.
- An upright iPad mini (744px) keeps the bottom bar with a two-column Home.

## Faults found and fixed on the way

- Half-folded like a book, the page in the first half could still be tapped while a sheet was open in the second. The backdrop now covers both halves; the sheet stays in its own.
- On a 280px cover display with the largest text, the chosen account's balance made the transaction sheet wider than the screen. It now wraps. This fault was already on `main`.
- On an open fold the Home scenery covered only the middle of the screen.

## Checks

- `scripts/ui-qa/device-compatibility.cjs`: 39 steps each in English and Arabic, at normal and largest text. The script followed an older design and already stopped on `main`; it now checks the two halves, that a sheet blocks both of them, and the web dock before iOS's own bar takes over.
- `src/lib/layout.test.js`, `src/lib/duoColumns.test.js` and `src/AppDuo.test.js` cover the limits, the open record and the navigation of each device.
- Fold, hinge and iPhone Duo were simulated in a browser. No real foldable, tablet or iPhone Duo was used.

## Rollback

Revert the pull request. No data, setting or database change is involved.
