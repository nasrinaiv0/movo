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
- Lens (owner follow-up, same day: "100% refraction effect and no borders", given the Clarity liquid-glass settings:
  refraction 100, dispersion 63, highlight 100, blur 0). This reuses MOVO's existing port of that lens instead of
  loading the third-party script, which the app's CSP would block anyway. Refraction and dispersion drive the lens
  map; the reference's highlight is a soft CSS sheen on the highlight, not a separate setting the code reads.
  - `src/components/DockRefraction.js`: the map builder is shared through `useLensMap` and `LensFilter`.
    - `DockRefraction` (the whole bar, with Glass on, 120%) is unchanged.
    - The new `PillRefraction` (`#movo-pill-lens`) builds the same lens for the tab highlight at
      `PILL_CLARITY.refraction` = 100, sized to the highlight and rebuilt only when that size changes.
  - `src/App.js` mounts `PillRefraction` wherever the web dock is used (web and Android, not the iPhone app).
- `src/App.css`: new final block. While `is-gliding` is set, the highlight:
  - sits above the icons as a clear lens: no border, no box-shadow, no blur, only a slight saturation;
  - uses a nearly clear fill with a soft corner sheen as its highlight (never a line);
  - in Chromium (`@supports backdrop-filter: url()`), refracts the icons through `#movo-pill-lens`. They bend at its
    rounded edge and split into colour, while the centre stays optically flat;
  - in Safari on the web, keeps the clear sheen without refraction;
  - with reduced transparency or more contrast, gets a solid fill and stays behind the icons.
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
- `src/components/DockRefraction.test.js`: the highlight's lens keeps the Clarity optics at 100% refraction, scales
  with display density, and bends only along its edge.
- Playwright, gliding Home → Transactions and frozen at 40, 70 and 100 ms (dark and light):
  - computed `backdrop-filter: url("#movo-pill-lens") saturate(1.35)`, `box-shadow: none`, border 0;
  - the wallet, Plus and list icons visibly bend and split into colour where the highlight's edge crosses them.
- Playwright at 430×932 (dark and light), Home → Menu and Menu → Wallet: during the glide the computed `scale` peaks
  at about `1.41 1.10`, `z-index` is 2 and `is-gliding` is set. All of them clear within 360 ms. Frames show the
  stretch staying inside the bar.
- Full Jest suite (326 suites, 2,276 tests), `tsc --noEmit`, strict build and the documentation gate pass locally.

## Remaining gates

- Hosted CI and Vercel production build after merge. Android shows it after its next app build; the iPhone app is
  intentionally unchanged.
