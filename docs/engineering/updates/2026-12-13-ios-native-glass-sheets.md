# 2026-12-13 — iOS sheets on Apple's Liquid Glass

Owner request (2026-12-13): use the built-in iOS glass effect for MOVO's sheets on iPhone, with contents that stay readable and high resolution. Of the options offered (CSS imitation, native glass behind sheets, or a native rebuild of the screens), the owner chose native glass for sheets only.

## Constraint

`UIGlassEffect` blurs and refracts only native layers that sit under it. MOVO's sheets and the page behind them are drawn inside one `WKWebView`, so a glass view placed above the web view would blur the sheet's own text, and one placed below it would see nothing.

## Design

The page behind a sheet is static while the sheet is open, because sheets are modal. That makes a snapshot of the page an exact stand-in for it:

1. **Capture** (`captureSheetBackdrop`). The new sheet's backdrop carries `data-glass-capture` (opacity 0, no pointer events; not `visibility: hidden`, so the focus move into the dialog still works). `WKWebView.takeSnapshot` with `afterScreenUpdates = true` captures the page at screen scale (1206×2622 on a 6.3" iPhone). If no answer arrives within 180 ms, the sheet is shown normally.
2. **Reveal.** The sheet slides in as before, with its normal opaque background.
3. **Glass** (`showSheetGlass`). After the entrance animation ends, the plugin inserts a non-interactive container under the web view's scroll view:
   - the snapshot;
   - the dim colour read from the sheet backdrop;
   - a `UIGlassEffect(.regular)` panel at the sheet's frame, with continuous corners (top corners only for bottom sheets) and `tintColor` = the sheet's own background at 66%.

   The web view becomes non-opaque. The web side then adds `html.native-sheet-glass`, which hides the page (`visibility: hidden` on `.movo-app`, visible again on the active sheet backdrop) and makes the html/body, backdrop and sheet backgrounds transparent. Text, fields, buttons and sticky footers keep their normal colours.
   Confirmations (`.confirm-layer`) and the status toast portal into `.movo-app`, so they are made visible again over the glass; a sheet opened from a sheet joins the stack below.
4. **Updates.** A `ResizeObserver` and visual-viewport resize (keyboard) move the panel through `updateSheetGlass` without animation.

The sheet returns to its opaque look, with the page shown again before the native views are removed, when:
- it is dragged or closing;
- another sheet opens on top (only the topmost has glass; closing it restores glass to the one below, using that sheet's own capture);
- the window width changes (the snapshot would no longer match);
- Reduce Transparency is on;
- the snapshot fails or the plugin refuses.

At most 4 captures are kept, and each sheet releases its own on unmount.

On iOS 15–25, the thick system blur material plus the sheet colour gives the same contrast. The web, Android and Jest builds are unchanged: `nativePlatform()` is not `ios` there, so the sheet renders exactly as before.

## Files

- `src/lib/nativeSheetGlass.js` (new): capture, reveal and glass sequencing; the sheet stack; tint and dim read from computed styles.
- `src/components/ui.js`: `Sheet` registers itself, holds the capture attribute, and suspends the glass while dragging or closing.
- `src/App.css`: appended "iOS native glass sheets" block.
- `ios/App/App/SheetGlass.swift` (new) and `MovoNativePlugin.swift`: five plugin methods (`captureSheetBackdrop`, `showSheetGlass`, `updateSheetGlass`, `hideSheetGlass`, `releaseSheetBackdrop`) with validated, clamped inputs.
- `ios/App/App.xcodeproj/project.pbxproj`: adds `SheetGlass.swift` to the App target.
- `docs/IOS_APP.md`: Liquid Glass sheets section.

## Tests

`src/lib/nativeSheetGlass.test.js` (9 tests):
- no native calls off iOS;
- the capture → reveal → glass order and its payload (frame, radius, tint, dim);
- drag/close suspension;
- refusal and failed capture;
- the 180 ms capture timeout;
- stacked sheets handing the glass back;
- a width change retiring the glass;
- colour parsing;
- confirmations and the toast staying visible while the page is hidden.

The full Jest suite, typecheck, strict build and documentation gate run in the PR.

## What has not been verified

The look on an iPhone has not been seen yet. CI compiles the Swift on macOS, but the current acceptance test does not open a sheet. A screenshot step that opens a sheet will be added to `MOVOAcceptance.swift` after #428 (which rewrites that file) merges. Until then, the visual result, the snapshot timing and the keyboard behaviour are unverified on a device or simulator.

## Data, security and compatibility

- No financial data, schema, RLS, grants, API or preferences change.
- Snapshots are kept only in memory, never written to disk, and are released when their sheet closes. They show what is already on screen.
- The new plugin methods accept only a short id, finite numbers (radius clamped to 0–60), `#rrggbb` colours and alphas clamped to 0–1.
- Accessibility: the native container is non-interactive and hidden from VoiceOver. Reduce Transparency keeps the opaque sheet.

## Rollback

Revert the commit. The web sheet is untouched by the native side's absence: without the plugin methods, `showSheetGlass` rejects and the sheet stays opaque.

## Remaining release gates

- An iPhone simulator screenshot of a sheet with glass (CI step after #428), in light and dark.
- A check on a real device for keyboard-raised sheets.
