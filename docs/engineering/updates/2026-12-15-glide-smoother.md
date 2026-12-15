# 2026-12-15 — Bottom bar glide: smoother, with better refraction

## Change

- **Request.** The owner asked for the bottom bar's moving highlight to be smoother and to refract better.
- **Measured before the change.** A per-frame recording (Chromium, 430×932) showed three problems:
  - the highlight jumped from its resting tint to clear glass in one frame when the glide started, and jumped back when it ended;
  - the stretch peaked at 1.4× after about 110 ms;
  - the slide ran on a different 260 ms curve.
- **Motion** (`src/lib/dockGlide.js`).
  - The slide (CSS `transform` transition) and the stretch share one 440 ms curve, `GLIDE_EASE`.
  - The stretch is capped at 1.3× and the lift at 1.06.
  - The keyframes also animate `--glide` (0 → 1 → 0). It is registered with `@property` in `App.css`, so it interpolates smoothly.
  - CSS mixes the highlight's resting colour (`--glide-rest`, read at the start of the glide) into the lens by `--glide`. The sheen alpha follows the same value.
  - After the change, the recording shows the colour and shape changing continuously from rest to lens and back. The lens stays between where it starts and where it lands.
- **Refraction** (`src/components/DockRefraction.js`).
  - Moving lenses add a gentle magnification across the whole face (`DROP_ZOOM` 0.08, about 1.09×) on top of the edge bend.
  - The displacement map is normalised to its largest shift, so the 8-bit channels keep full precision.
  - Still surfaces, such as the header capsule, keep the flat centre.
- **Chip rows.** They use the same glide and blend. Chip labels fade their colour; that fade is off with reduced motion.

## Data and security

- None. This is presentation only.

## Validation

- Unit tests cover:
  - the keyframe shape (stretch bounds, `--glide` 0/1/0, increasing offsets);
  - the magnification (samples toward the centre, the centre is fixed, nothing outside the corner).
- Full suite: 326 suites, 2,282 tests.
- `tsc --noEmit` and the strict build pass.
- Playwright frame log and screenshots in light and dark.

## Rollback

- Revert the commit.

## Remaining gates

- Hosted CI and review.
- Production deploy after merge.
- Android shows the change after its next app build. The iPhone app is unchanged by design.
