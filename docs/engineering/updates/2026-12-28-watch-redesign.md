# Watch apps redesigned (Apple Watch and Wear OS)

28 December 2026 · Claude · `claude/watch-redesign-179843835321293` · #538 · base 9b426c59

The owner asked for a better watch design: no star icon, softer and more premium, no sharp edges, smaller text.

## What changed
- `ios/App/MOVOWatch/MOVOWatchApp.swift`: the MOVO mark and name sit in the title line under the clock, so Quick Log is the first thing on the page. They fade out as soon as the page scrolls, so the green mark never lies on the green button. On watches shorter than 240 points the ring is smaller, so two lines of text and both buttons fit without scrolling. Income, Bills and Ask are round buttons. From the xxLarge text size they become full rows with their full names. NasrinAI has its own dotted sphere; `sparkles` and the stock wallet glyph are gone. The marks are drawn in code from `src/components/MovoLogo.js` and `src/components/Icon.js`, so there is still one source file and no asset catalog.
- `android/wear`: the same design as rounded rows, which suit a round screen. The buttons no longer use the default Material background, shadow or near-square corners. Icons are vector drawables made for MOVO.
- Both: a tap opens a page that fills the screen. A ring travels while the phone is asked, then closes around a tick. If the phone cannot be reached the page says so and offers Try again and Close. Before, a small line of text changed under Quick Log and could be off screen when a lower button was tapped.
- Both: a finished message is cleared when the app leaves the screen, so it is not shown again later.
- Motion is a short ease-out with no bounce and no haptics. The ring stands still with Reduce Motion or, on Wear OS, when animations are off.

## What did not change
The four actions, the single fixed word or link sent to the phone, the 15 second limit, and the rule that a watch never logs, receives or keeps anything. The page says "Open MOVO on your iPhone to finish" and never that something was saved. No permissions, network calls, data, accounting, migrations, signing or store settings changed.

## Checks
- `python3 scripts/test-wearable-contract.py`: passed, 19 checks. One is new and keeps a star or sparkle icon from coming back.
- `src/AppWear.test.js` and `src/lib/native.test.js`: 14 passed. `scripts/apple-release/*.test.cjs` and `scripts/companion/*.test.cjs`: 67 passed. `scripts/apple-release/test_release.py`: passed.
- Wear OS: compiled here against Android 36, shrunk with R8, and drawn with Robolectric's native graphics on a small round, a large round and a square watch, and at 200% text. That caught hard cut edges, a broken word at 200% and an uneven icon column, all fixed. A second look moved the text of the longest button away from its right edge.
- `WearLayoutTest` now also checks the answer page: what it says, both controls at least 48dp and fully visible, and the way back. No earlier assertion was loosened. `wear-compatibility.yml` saves a picture of that page.
- Apple Watch simulator, run 52238266551: this branch's Swift file compiled without errors, then a copy with only the start states added for pictures was photographed on three sizes (Series 46 mm, Ultra and the smallest SE) in eight states each: home, asking, answered, phone not reached, end of the page, and three at a larger text size. The larger text turns the round buttons into rows. Two faults were found in these pictures: on the 40 mm watch Close and Try again ran 6 points off the bottom of the answer page, and a scrolled page put the mark on top of Quick Log. Both are fixed, and run 52244925683 on the 40 mm, 42 mm and Ultra watches shows it: the 40 mm buttons now end 11 points above the bottom edge, and the mark is gone on a scrolled page. In the largest text the 40 mm watch also shortened “Try again” to “Try ag…”, so there the two buttons now stand under each other (run 52249324569: passed; that page scrolls to both full buttons).
- Wear OS emulators, run 52239264805 on `fcd949c6`: small round and large round passed, 3 tests each, and their pictures match the local ones. Run again after the button text moved: run 52241908358 on `4d3ec684`, both sizes passed, 3 tests each with no failures, and all eight pictures were looked at.

## Limits
Not checked on a physical watch, and a real answer from a paired phone was not part of these pictures. TestFlight build 1.0.31 still has the earlier Watch design; people get this one with the next Apple build and the next Wear OS build.

## Roll back
Revert this change. Nothing is stored, so there is nothing to migrate back.
