# MOVO widgets listed one by one on iPhone, and Week by category

2026-12-23 · Claude · branch `feat/ios-widgets-siri-20261223` · owner requests of 2026-12-23, the last one to use MOVO's own graph and not another app's look. Not merged, deployed or released.

## What changes for a person on iPhone

- iOS's Add Widget screen lists MOVO as eight widgets, each with its own name, description and preview: Week by category, Money flow, Spending by category, Recent transactions, Financial planning, Subscriptions, Mixed widget, and MOVO (any card, picked with Edit Widget). Before, there was one entry and its preview showed only dots.
- **Week by category** is new, in medium and large. It draws MOVO's own graph: a bar for each of the last seven days, as high as that day's spending and stacked in the colours of the chosen categories. Grey is everything else. A tap on a bar shows that day: its total, and what went to each category.
- A tap on a category opens an empty expense in it. The category stays, whatever is typed as the description. This also works while the amounts are hidden.
- In MOVO's Widget gallery the person picks up to eight categories. The start is Food, Bills, Shopping and Transport. It is never "most spent", because the categories stay on the Home Screen when the amounts go. They are offered and stacked in an order in which neighbours have clearly different colours. On a day that skips some categories, similar colours can still meet, for example Food's blue and Transport's violet. The gap between the parts, and the names and amounts below, tell them apart then.
- Edit Widget on these widgets offers only the mascot.
- A widget added there before its card is set up in MOVO says so. A tap opens that card's page in the Widget gallery, also when a Mixed widget already shows the same kind of card.

Widgets that are already placed stay as they are. `MOVOCompanion` is still the widget with the card picker and the only one for the Lock Screen.

## Previews

iOS asks for a preview before a widget is added. It shows the real layout with fixed shapes. Every amount is dots. MOVO has no sample data, so no made-up amount appears there, and none of the person's own (`CardExample.swift`).

## Privacy

- Hiding amounts, signing out and new figures now refresh every widget, not one kind. Otherwise the new ones would have kept their amounts. `looks.test.cjs` guards this.
- Two links are new. `movo://widget/log/<category>` carries one of twelve fixed names, and `movo://widget/setup/<card>` one of the 27 card names. Neither holds an amount, a wallet or text, and other names are refused.
- iOS lists all eight to everyone. On the free plan only Recent transactions and the five free cards of the MOVO widget can be filled. Spending by category needs Platinum 2.0 and the others Gold. A widget outside the plan opens its page in the gallery.
- Amounts are off until the person turns them on, and go after one hour, at midnight, with App Lock and on sign-out.
- The Android packet is unchanged.

## How it is built

| Part | File |
| --- | --- |
| The eight entries and one shared timeline | `ios/App/MOVOWidgets/Widgets.swift` |
| The week's bars and the categories | `ios/App/MOVOWidgets/Glance.swift`; in the gallery `DetailPreview.js` |
| Previews without amounts | `ios/App/MOVOWidgets/CardExample.swift` |
| Heights and shares of seven days | `src/companion/widgets/detail.js` (`glance`) |
| Links | `src/companion/widgets/routes.js`, `launch.js` |

Widget kinds (`MOVOCompanion`, `MOVOCompanion.flow` and so on) must never be renamed. iOS knows placed widgets by them. A widget bundle takes ten entries, and all ten are used.

## Checks

- Swift 6.2 on Linux compiles and runs the packet, preview, link and day tests against the app's own packet (26,170 bytes, limit 48 KB).
- 403 test files with 3,210 tests, the type check, the strict build, 56 script tests and the release script tests pass.
- Week by category was opened in a browser as the iPhone app in light, dark, Arabic and the largest German text, and on a 320-pixel screen. Amounts up to ₱1,250,000.00 were checked on screens of 375, 390 and 402 pixels: they stay whole, and take wider columns when they need them. Long names can be shortened with dots. Nothing leaves the screen.
- The staged Arabic text file has no English left except the name MOVO.

In the medium size the touch area of a category is 36 points high, below MOVO's 44, because the bars need the height. In large it is 44.

**Not proven yet:** a Mac has to compile the SwiftUI parts. The companion workflow does that on a pull request and now draws 50 picture sheets, among them the previews. iOS's Add Widget screen itself has not been seen with these widgets, on a simulator or a phone.

## Before it reaches a phone

A TestFlight build made without **Include the Home Screen widgets** never lists MOVO there. The steps are in [Home Screen widgets](../../app-store/GITHUB_IPA_RELEASE.md#home-screen-widgets).

## Rollback

Revert the commit. The seven new widgets then disappear from Home Screens, and the one with the card picker stays.
