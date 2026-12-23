# Compact Financial planning and four iPhone fixes

Claude · [#504](https://github.com/nasrinaiv0/movo/pull/504) · 23 December 2026 · Draft

The owner sent five iPhone pictures and asked for four fixes and a full check of Financial planning: compact, easy to use, and right on every screen size. This changes layout, wording and native appearance only. No repository call, saved shape, accounting rule or database object changed.

## Loading screen without the pale strip

- **Cause.** iOS 26 blurs the top edge of a scrolling web view by itself. While MOVO loads, no page has told the native side which edge it wants, so the system's own blur stayed on over the loading picture.
- **Fix.** `GlassChrome.swift` hides both edge effects from the moment the web view exists. A page turns its edge on when it opens. `lib/nativeChrome.js` sends `edge: 'none'` while nothing is on screen.
- **Clock.** Status text was black on a dark loading picture. `public/splash.js` and `lib/systemBars.js` now ask for light or dark status text from the background the picture uses.

## The mascot stays in the Home header

- The Home header now stays in place while the page scrolls, so the mascot and greeting float beside the native search, bell and gear buttons. Before, they scrolled away under the native edge while the buttons stayed.
- Short screens pin a smaller header. A chosen header photo keeps its own scrolling, because the photo belongs to the top of the page.
- `MOVOAcceptance.swift` now checks on the simulator that the greeting stays within 4 points of its place after a swipe.

## One height for Add transaction

Expense, Income and Transfer use one sheet height. The amount, date, keypad, receipt and Save stay in the same place when the type changes. On screens too short for the whole form the inside scrolls and the sheet keeps its size.

## Receipts when collecting

"Attach received receipt" is in the Record collection sheet: a photo or PDF up to 10 MB, saved with the collection. It was already part of this pull request. The app on the owner's phone was built from `main`, which does not have it. It needs balances shown and a connection with cloud write access; otherwise the sheet says so.

## Financial planning

| Before | Now |
| --- | --- |
| Net worth card above the tabs on every tab | Tabs first; the net worth card is on Overview only |
| Settled records listed with a large disabled Collect | "Closed" group with a count, folded; no Pay or Collect in it |
| Pay, Edit and Delete as three wide buttons | One main button, with 44-pixel icon buttons for Edit and Delete |
| Every loan field shown at once | The main fields, then "More options"; it opens itself when a required choice inside is missing |
| Empty number fields | An example in every typed field, and the number keyboard |
| One field per row | Two short fields side by side, one per row when text is large |
| Record payment printed in black on green | White on green |
| Bill amounts visible while balances are hidden | Hidden like everywhere else |

Heights on a 402-pixel iPhone with the same records, before and after:

| Screen | Before | After | Sheet | Before | After |
| --- | --- | --- | --- | --- | --- |
| Owed to you | 1,313 | 874 | Add a bill | 705 | 526 |
| Loans & debts | 1,169 | 874 | Add a loan | 1,065 | 529 |
| Goals & Plans | 1,516 | 1,125 | Record money owed | 781 | 602 |
| Bills | 1,377 | 1,131 | Record collection | 591 | 510 |

- `components/PlanningRecord.js` draws loan and receivable cards and the Closed group.
- Figures never break between digits. With large text on a narrow screen, the figure moves under the name.
- iPhone draws an empty date field as a blank box, so MOVO adds a calendar picture to it.
- A closed loan still opens when tapped, for a correction. A closed receivable can be edited, deleted or have its receipts opened.
- New words are translated into the 11 other languages by AI and still need a native speaker's review.

## Checks

- `FinancialPlanningCompact.test.js` is new: tabs, Closed group, folded fields, examples and hidden bill amounts.
- Older expectations changed on purpose, because the owner asked for the new behaviour:

| Test | Expected before | Expects now |
| --- | --- | --- |
| `ReceivableActionButtons`, `ReceivableProof` | A disabled Collect on a settled record | No Collect at all |
| `HomeHeaderEdges`, `ScrollEdge` | The plain iPhone Home header scrolls away, without the page's own blur | It stays, over the page's blur, at the same height |
| `nativeChrome` | No edge named while MOVO loads; Home waits for scrolling | `none` while loading and under a pinned Home header |
| `CodeField` | Reads every rule after the hairline block | Reads that block, then checks that no later rule restyles a field being typed in |

- `TransactionSheet` and `systemBars` only gained tests.
- `FinancialPlanning.test.js` passes as it was.
- Every planning tab and sheet was drawn on iPhone at 390 and 402 pixels, at 320 pixels, on a tablet and a desktop, in light and dark, Arabic and German, at the largest text, empty, with balances hidden and without write access. No page scrolls sideways.
- The Add transaction sheet was measured in 11 layouts and the Home header in 14.
- `solid-panels.cjs` still expects pure white sheets. `main` changed the sheet colour in #512, so its colour check was already out of date and is not part of CI. Its navigation and overflow checks pass.
- **Not proven here:** the loading strip, clock colour and floating header use iOS itself. The simulator run on the final commit has to show them, and then a phone.

## Rollback

Revert this commit. Saved records and settings need nothing.
