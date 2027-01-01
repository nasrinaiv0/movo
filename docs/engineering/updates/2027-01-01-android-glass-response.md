# MOVO Android glass and tab response

Codex · 1 January 2027 · Based on [7daaa4c](https://github.com/nasrinaiv0/movo/commit/7daaa4cc73e84ef524352ca80d2f6311a65080c1)

## What changed

The owner reported delayed navigation and asked for the same refracted edges and soft interior as the iOS app. A trace showed a synchronous layout read after highlighting the tab. A separate 12-step clarity adjustment repeatedly created the glass worker and searched the whole app.

- `src/App.js` saves the page position with the touch geometry, refreshes it on scroll and reuses it on Android release. Keyboard, cancellation, hold and slide, and Back retain their existing paths.
- `src/glass/AndroidGlass.{js,css}`, `parts.js`, `src/components/DockRefraction.js` and `SearchOverlay.js` use a bounded displacement map and frost over the live WebView backdrop. A single neutral pass bends edges without splitting colours. The screen under Search is opaque, with a local accent curve beneath the input. Buttons, input and focus rings remain interactive HTML. The dock, floating actions, header, menus and panels keep their own geometry.
- `GlassLayer.js`, `Glass.css`, `layer.js` and `dockLens.js` keep existing kit scenes through clarity and theme changes. They stop idle layout work, ignore text and renderer-only changes, and retain a static fallback. Older WebViews without the direct filter keep the supported kit or CSS path. UIKit remains responsible for iOS.

## Evidence

Fictional guest, blocked external traffic, Linux Chromium. The reference browser run used the same app sources as main. These are single local runs. The second timing is a frame callback, not physical display latency.

| Touch test | Release to DOM before / after | Release to next frame before / after |
|---|---|---|
| 412 px, normal motion | 95.8 / 61.9 ms | 194.2 / 73.0 ms |
| 360 px, reduced motion | 75.8 / 57.1 ms | 182.3 / 87.4 ms |

The 12-step slider probe went from 12 to zero new workers, 168 to zero whole-app scans and 13 to zero long tasks during the adjustment. A 412 px light and 360 px dark check sampled a controlled pattern behind the dock. Edge brightness changed from 135 to 255 and 13 to 146 respectively. Interior stripe contrast fell from 120 and 133 to 4, confirming both bending and softening.

- Focused tests for the layer, dock, motion and lens passed 49/49 after regression failures. Node 26 production build passed with 421 suites, 3,584 Jest tests, 20 Node tests, translations, type checking and the offline worker.
- Run `node scripts/ui-qa/android-glass.cjs` against the built app with Playwright, pngjs and an installed Chromium. It verifies the dock, quick actions, transaction sheet, search, clarity changes, contrast, glass off/on and the outgoing page read. `node scripts/ui-qa/tab-response.cjs` covers tap, slide, cancel, keyboard, Quick add and iOS dock dimensions. Inspected rendered screens from both themes.

## Release and rollback

No schema, account, API, purchase, entitlement, signing or deployment changes. No screen recording or upload of page content. Revert this change together to return to the former renderer and navigation timing. Remaining checks include CI on the pushed commit and comparison on a physical Android phone with the iOS app, including lower-power devices. Browser results cannot establish frame-for-frame parity with UIKit.
