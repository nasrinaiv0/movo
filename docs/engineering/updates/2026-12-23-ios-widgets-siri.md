# iPhone widgets with real layouts, a mixed widget, and more Siri pages

2026-12-23 · Claude · branch `feat/ios-widgets-siri-20261223` · owner requests of 2026-12-23. Not merged, deployed or released.

## What changes for a person on iPhone

- **Money flow** shows In, Out and the net amount over paired bars, by day, week or month.
- **Recent transactions, Subscriptions and Upcoming bills** are lists with a category symbol, the date and the amount. Late bills are marked.
- **Financial planning** (new card) shows net worth, assets, liabilities, bills due, loans, money owed to them and goals.
- **Spending by category** is a donut with percentages, and the mascot in the middle.
- **Mixed widget** (new card) puts one to four of these in one widget. MOVO changes the combination through the day, and a shuffle button changes it at once. The person can pick the parts and turn shuffle off.
- **Mascot:** iPhone's own Edit Widget screen can keep the card's mascot, choose another of the twelve, or show none. The plan decides which signs are offered.
- Tapping a row or a part opens its own page in MOVO.
- **Siri and Shortcuts** can also open money flow, recent transactions, spending breakdown, upcoming renewals, net worth, budget limits, savings goals and the widget gallery. "Hide my balances in MOVO" turns amounts off in MOVO and on its widgets. The gallery lists what to say.

Android and the web keep their cards as they were. `detail.test.js` checks that their data has none of the new fields.

## Privacy

- Amounts stay off until the person turns them on for a card. App Lock, protected profiles, offline copies, hidden balances, midnight, sign-out and one hour still hide them.
- Names of shops, bills and subscriptions are new on a widget. They have their own switch, **Show names of shops and bills**, off by default. Without it a row says the category or the kind of payment.
- Siri never receives or reads out an amount. It opens a page in the unlocked app. Turning balances back on has no spoken command.
- The packet still holds no account ID, wallet name, note, receipt or record ID. Its limit is 48 KB (the fixture is 22,740 bytes).

## How it is built

| Part | File |
| --- | --- |
| What each card says | `src/companion/widgets/detail.js`, `data.js` |
| The shared packet and its checks | `ios/App/MOVOWidgets/CardPacket.swift` |
| Mixed parts, donut angles and the mascot rule | `ios/App/MOVOWidgets/CardMix.swift` |
| Drawing | `ios/App/MOVOWidgets/Cards.swift`; the same look in the gallery: `DetailPreview.js`, `looks.js` |
| Siri pages | `ios/App/App/MOVOAppIntents.swift`, `src/lib/shortcutPages.js` |

`scripts/companion/packet.fixture.json` is written by the app's own test and read by the Swift test, so both sides agree on one real packet. Rewrite it with `UPDATE_WIDGET_PACKET=1` and the `detail.test.js` test. `looks.test.cjs` checks that colours, symbols and card names match in both languages.

In and Out use a dark green and a light red (light green and dark red at night). The earlier pair was too close for people who do not tell red from green. Out always stands to the right of In, and both have their words.

## Checks

- Swift 6.2 on Linux compiles and runs the packet, mix, donut and mascot tests against the real packet.
- Every card was drawn in the gallery style in small, medium, large and extra large, in light, dark and tinted. The gallery was then opened in a browser as the iPhone app, in light, dark, Arabic and the largest German text. Seven faults showed and are fixed: a cut first donut slice, names squeezed in a mixed widget, one white for every slice when tinted, icons lost on a tinted background, dark green income on a dark card, amounts repeated under the card, and a medium mixed preview taller than the real widget.
- The full test suite, the type check, the strict build, the widget script tests and the release script tests pass. The [widget list](2026-12-23-ios-widget-list.md#checks) record has the counts for the finished branch.

**Not proven yet:** the SwiftUI drawing (`Cards.swift`, `Widgets.swift`) and the Siri actions are only checked for syntax here. A Mac has to compile them. The companion workflow does that on a pull request and also draws the picture sheets. Nothing has run on a real iPhone.

## Rollback

Revert the commit. Saved cards keep working: the two new card names and the new choices are ignored by the earlier version. Remove a Mixed or Financial planning widget from the Home Screen if it stays empty.
