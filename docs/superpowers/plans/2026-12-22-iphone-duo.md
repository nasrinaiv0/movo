# iPhone Duo Implementation Plan

> **For agentic workers:** execute natively with superpowers:executing-plans. Steps use checkboxes.

**Goal:** MOVO places its bars, columns and sheets on iPhone Duo the way Apple's own apps do, and changes nothing on any other device.

**Architecture:** UIKit reports where the system puts bars. `layout.js` turns that into one layout value, which the web shell and the native bars both follow. Detail screens keep the same React component and change from a sheet to a second column.

**Spec:** [`../specs/2026-12-21-iphone-duo-design.md`](../specs/2026-12-21-iphone-duo-design.md)

## Design and architecture brief

1. **Visual system:** existing MOVO surfaces, no borders, no rims, Depth setting respected. The second column is an opaque `--bg` surface.
2. **Layout and action budget:** one list and one detail. No new buttons. An empty detail column shows one line of guidance.
3. **Motion:** the detail column cross-fades (`opacity`, 0.2 s ease-out) and is instant with Reduce Motion. Folding never replays an entrance.
4. **Architecture:** `barPlacement` from Swift, then `iosInterface.js`, `layout.js` and `App.js`. Absent on every other device, where today's rules stay.
5. **Edge cases:** no selection, a deleted selection, Arabic, 130% text, keyboard open, folding while typing.

## Global constraints

- Android foldables, iPad, other iPhones and the web must not change. Gate on the Duo signal, never on `layout.companion` or a device name.
- The bar's side is physical. Apple: it "stays on the same side of the device in right-to-left languages" ([tech talk 111462](https://developer.apple.com/videos/play/tech-talks/111462/)). MOVO's language must never move it. This corrects the design, which followed the host's layout direction.
- Place bars with `UIView.layoutGuide(for: .bar(onEdge:extent:))` using `UIRectEdge` (iOS 27.1). An Apple engineer recommends it for custom bars in [thread 847835](https://developer.apple.com/forums/thread/847835).
- No financial logic, storage or API change. Every new string needs 11 translations.

## Known limit

I found no confirmed way to fold the simulator in Xcode 27.2: `simctl` has no command for it. XCTest can rotate the device. The half-folded pose is checked in Chromium with injected geometry until a person tries it in Xcode or on a phone.

## Review focus

- MOVO in Arabic on an English phone: the bar stays on the camera's side.
- Folding with a half-typed note open: same text, same scroll position.
- A selected transaction is deleted: the column returns to its empty state.
- The keyboard opens in the detail column: the focused field stays visible.
- An older installed app without the new signal: today's layout.

## Tasks

### 1. Measure the real device
**Files:** `ios/App/App/MainViewController.swift`, `ios/App/UITests/MOVOAcceptance.swift`, `scripts/ios-simulator-smoke.py`, `.github/workflows/ios-build.yml` and their tests.
- [ ] Debug simulator builds write one line of geometry per layout to `Documents/movo-pose.log`. No user data, nothing in Release.
- [ ] `testPosesOnDuo` rotates the device and relaunches in Arabic. The script prints the lines as a notice.
- [ ] `duo_only` runs one Mac job instead of three.
- [ ] Record the results in the spec: window size, size classes, edge, safe area and bar guides per pose.

### 2. One placement signal
**Files:** `MovoLayout.h`, `MainViewController.swift`, `MovoNativePlugin.swift`, `src/lib/iosInterface.js`, `src/lib/layout.js` and tests.
**Produces:** `windowBars: { placement: 'left' | 'right' | 'bottom', inset: number }`, sent only where UIKit reports a vertical bar edge or an open Duo held upright. `layout.bars` carries it in the web app.
- [ ] Tests: absent signal gives today's result for every existing case; each placement gives the right rail side; invalid values are ignored.

### 3. Bars on the correct side
**Files:** `src/lib/nativeChrome.js`, `GlassChrome.swift`, `src/Workspace.css`.
**Consumes:** `layout.bars`.
- [ ] Add a physical `left` placement. Pin the rail to the bar guide. Use the measured inset once instead of rail width plus safe area.
- [ ] Back and page buttons sit above the tabs when they fit, otherwise in the header.

### 4. List and detail
**Files:** `src/components/ui.js` (`Sheet` gains `column`), `src/App.js`, a new `src/DuoLayout.css`.
- [ ] Transactions first, end to end, then Wallet, Menu and Settings.
- [ ] As a column: no `aria-modal`, focus trap, scroll lock, backdrop, sheet glass, hidden bars or Back layer: Back leaves the screen, because nothing covers it.
- [ ] Test: sheet to column to sheet keeps the same DOM node, scroll position and typed text.

### 5. Half-folded
- [ ] Two equal halves with nothing on the fold. The four list screens keep their two columns and document scrolling (`.has-fold`). Home and NasrinAI keep the existing one-pane layout with the tabs in the other half.
- [ ] Sheets centre within one half.

### 6. Acceptance
- [ ] `MOVOAcceptance.swift` asserts per pose instead of by window width.
- [ ] Full Jest suite, typecheck, strict build, hosted Duo run, updates and handover.
