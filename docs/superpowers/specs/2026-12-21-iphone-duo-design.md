# MOVO on iPhone Duo

2026-12-21 · Status: **approved by the owner, paused before any code.** The owner asked to finish the other open tasks first. Branch from #512 at `a2e12a83`.

## Intent

The owner asked for the iPhone Duo UI to follow Apple's native behaviour. Today MOVO always puts its bar on the right, shows one wide column when open, and fills half the screen with buttons when half-folded.

## Approaches

- **A (chosen):** keep the hybrid app; place MOVO's own bars with Apple's bar edge and bar layout guide, and add list + detail on the open display.
- **B:** real UIKit tab, navigation and split controllers around the one web view. Closer to native, but navigation stacks would have to be faked.
- **C:** native rewrite. Conflicts with the instruction to preserve the architecture.

## What people see

- **Closed:** bars on the camera's side. Back and page buttons first, tabs below. Sheet buttons at the side.
- **Open, landscape:** bars on the right. **Open, upright:** bars along the top and bottom.
- **Open:** Transactions, Wallet, Menu and Settings show the list beside the detail.
- **Half-folded:** two equal halves, nothing important on the fold. Sheets are centred within one half.
- Opening or closing keeps the page, scroll position and unsaved typing.

Not changed: other iPhones, iPad, Android, web, financial logic.

## Findings for the builder

- **Detecting the open display:** `verticalBarEdge` is unspecified both on iPad and on an open Duo held upright. Tell them apart with phone idiom plus regular width and regular height, never a device name.
- **APIs (Apple documentation):** `UITraitCollection.verticalBarEdge` is `leading`, `trailing` or `unspecified` (27.1). Apple does not say whether it is physical, so resolve it with the host's layout direction. Observe `systemTraitsAffectingVerticalBarEdge` with `registerForTraitChanges`; a 180° turn may not trigger layout. `UIView.layoutGuide(for:)` is 26.0. `bar(onEdge:)` with a directional edge is listed as **27.2**, and `bar(onEdge:extent:)` with `UIRectEdge` as 27.1, so guard by SDK. `MOVO_DUO` covers 27.1 and later.
- **Unknown:** whether the safe area already contains the bar region. Measure on the simulator, then send the web the distance from the screen edge to the bar's inner edge instead of adding both.
- **Page buttons in the bar** can move in Swift alone; the title stays in the header, so page padding does not change. Fall back to the header when both groups do not fit.
- **List + detail:** keep `main.screen` scrolling with the document, because UIKit's header effect needs it, and put the second column in a fixed, opaque pane. For Transactions and Wallet the pane is the detail; for Menu and Settings it is the list. The same mechanism covers both fold directions, with the pane starting at the fold.
- **Continuity:** keep the detail `Sheet` as the same component and switch only its class and modal attributes, so opening the phone does not remount it.
- `scripts` and `MOVOAcceptance.swift` assert tabs on the right half at 600pt or wider. Replace that with one assertion set per pose. PR checks never run a Duo; use the `require_duo` manual run.

## Still to do

Implementation plan, code, tests, hosted Duo run. Nothing here has been built or tested.
