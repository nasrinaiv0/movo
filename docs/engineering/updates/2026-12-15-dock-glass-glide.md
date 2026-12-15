# 2026-12-15 — Bottom bar highlight glides like glass (web and Android)

Owner request, with a screen recording: when a tab is chosen, the bottom bar's highlight should move like a drop of
glass, as in the recording. It should build on MOVO's existing dock, on the web and Android, but not in the iOS app.

## Behaviour

- `src/lib/dockGlide.js` (new): `glideDockPill(pill, index)` moves the existing highlight (`--idx`, still slid by the
  CSS `transform` transition) and plays a one-shot Web Animations stretch on the independent `scale` property, so the
  two compose on the compositor.
  - The highlight widens by up to 42% (more for longer jumps) and lifts 10% at 38% of the way, then returns to rest.
  - It never shrinks below rest size, so there is no overshoot.
  - It stretches from its leading edge, so the stretch trails behind and never reaches past the end of the bar. The
    direction is mirrored for right-to-left languages.
  - Duration 360 ms, ease-out.
  - It remembers the last position it glided to in `data-glide-at`, because React also writes `--idx` when the
    screen renders. That way Back and other non-tap navigation glide as well.
- `src/App.js`: the touch-down handler (`pressNav`) and `syncNavToView` call `glideDockPill` instead of setting
  `--idx` directly. Nothing else in the dock changed.
- `src/App.css`: new final block. While `is-gliding` is set, the highlight:
  - sits above the icons with a light 1.5 px backdrop blur, so they show softly through it as through a lens;
  - has a faint light rim with a hint of warm and cool colour at its two ends;
  - has a slightly fuller fill in each theme.
  When it settles, it drops back behind the new tab.
- iOS app: `glideAllowed()` is false when `nativePlatform() === 'ios'`, and the app's native dock is untouched. Reduce
  Motion (`prefers-reduced-motion`, `html.ios-reduce-motion`) and tests (`canAnimate()`) also skip the glide. The
  highlight still moves instantly in every case.

## Data, security and rollback

- No data, account, network, database or permission change. Purely visual.
- Rollback: revert this commit. The highlight goes back to a plain slide.

## Validation

- `src/lib/dockGlide.test.js`:
  - no frames for no movement;
  - the stretch grows with distance, is capped and never goes below rest;
  - the stretch origin is mirrored for right-to-left;
  - the highlight moves without animating in tests.
- Playwright at 430×932 (dark and light), Home → Menu and Menu → Wallet: during the glide the computed `scale` peaks
  at about `1.41 1.10`, `z-index` is 2 and `is-gliding` is set. All of them clear within 360 ms. Frames show the
  stretch staying inside the bar.
- Full Jest suite (326 suites, 2,276 tests), `tsc --noEmit`, strict build and the documentation gate pass locally.

## Remaining gates

- Hosted CI and Vercel production build after merge. Android shows it after its next app build; the iPhone app is
  intentionally unchanged.
