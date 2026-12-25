# Web and Android: the iPhone app's glass, with its refraction in full

Date: 2026-12-25. Branch `feat/ios-look-web-android-20261225`, on top of `ui/device-layouts-20261225`.

The owner asked that the web app and the Android app follow the iPhone app's look: "especially for bottom nav, headers
button the glass sheet, glass theme use the uikit i installed here", and "make sure users of web app and android will
experience the 100% refraction of uikit glass". The kit is `@moerat/liquid-glass` 0.1.0; see
[React 19 and liquid glass](2026-12-23-react-19-and-liquid-glass.md) for how it is mounted.

## What changed

- **Refraction.** The kit bends what is behind the edge of the glass, but then showed only the frosted copy of that bend,
  so it could hardly be seen. `rimSharp` is now 1: the bent page is sharp at the edge and frosted towards the middle, where
  the icons and text are. The depth and strength of the bend are the kit's own.
- **No added colour.** The kit raised saturation by 8% (light) and 28% (dark). Both are 1, so the glass has the page's own
  colours. There is still no rim, outline, edge light or colour fringe.
- **Bottom bar.** A strip under the bar painted a veil of up to 78% and a blur over the page, and the glass drew that
  veil. It is removed once the bar's glass is on screen; the iPhone app has no such strip.
- **Header buttons.** The buttons on the right of a page's header, and of Home and NasrinAI, share one glass capsule, 44px
  high, as in `GlassChrome.swift`. Back stays a bare arrow. The capsule
  ends where the cards below end. On Home it reaches past them instead: Home's icons, compared with the version before in
  five layouts, English and Arabic, stay exactly where they were.
- **Sheets and alerts.** The page behind is dimmed and stays sharp. It used to be blurred by 8px.
- **Hand-over.** The kit's `data-lg-entered` says that a frame was sent, not that a surface's picture has arrived. Parts
  keep their CSS look until `data-glass-drawn` is set, so nothing is bare in between.

The numbers are changed by `scripts/liquid-glass-finish.cjs` after install, with a hash check of the original file.
The iPhone app uses UIKit's own glass and is not affected: the engine and these styles are for web and Android only.

- **Switches.** This branch's older switch rule stopped the knob's slide that has been live since #523. The knob slides and
  squashes again, and still turns to glass while held. Found by `scripts/ui-qa/choice-motion.cjs`.
- **Tab taps.** On the web a tab opened its page only after the next painted frame. While the graphics chip prepares the
  glass, just after the start, no frame is painted, so the page came up to 2 s late in software WebGL. The tap now waits
  60 ms at most (`afterPaint` in `lib/motion.js`). The Android app never waited.
- **Cloud Run image.** Its last stage installs the glass package too, so it now also receives `scripts/liquid-glass-finish.cjs`;
  the install stopped without it. A test compares the install step with what the image copies. The live site is on Vercel.

## Where the engine cannot run

It needs WebGL2 in a worker (Chrome and Android System WebView 111+, Safari 17+, Firefox 117+). Elsewhere, and with
Liquid Glass or transparency switched off, the same capsule and sheets are drawn by plain CSS, without refraction.

## Checks

Unit tests: which headers get a capsule, the hand-over, and the numbers in the installed package. Pictures in Chromium with
software WebGL: phone, fold, tablet and desktop, light and dark, English and Arabic. The market and choice-motion
browser checks pass; choice-motion now runs its four setups one after another, and the market check leaves out the glass's own
shadow when it looks for cut-off content. `device-compatibility.cjs` passes its 39 checks in English, Arabic and the
largest text; it asked for the strip under the bar and now accepts the bar's own glass covering it instead. `solid-panels.cjs` fails here and on `main`
alike: it is from November and still expects pure white sheets. Once the glass was ready the page kept 60 frames a second in
software WebGL; while it was being prepared, just after the start, nothing was painted for 1.4 to 1.8 s there. Without WebGL2
no part is marked as drawn, and the bar and the capsule keep their frosted look. **Not checked:** a real Android phone,
Safari, how long that pause is on a real
graphics chip, frame rate and battery use.

## Rollback

Revert the commit and reinstall `@moerat/liquid-glass`, because an already changed copy fails the hash check on purpose.
