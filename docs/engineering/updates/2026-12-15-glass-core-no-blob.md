# 2026-12-15 — Glass drop: no grey blob; the bar follows the chip glass

## Purpose

- **Request.** The owner sent a screenshot of the Transactions chip row with "it should be like this". They chose "Fix the grey blob", then added "the glass effect must follow what i sent to you the picture".
- **Cause.** The grey oval at the moving lens's edge appeared whenever an element carrying the SVG lens (`backdrop-filter: url(#…)`) was stretched with `scale`.
  - Chromium fills only the element's unscaled box with the filtered backdrop, and the stretched part beyond it is grey.
  - Proven on the built app at a paused frame. It persisted with displacement 0, with no map image, with a larger filter region and with no clip. It vanished with no scale, and with a plain `saturate()`/`blur()` backdrop on the same stretched element.

## Change

- **`src/lib/dockGlide.js`**
  - `playCore` / `rideSlide` / `stopCore`: a highlight's sibling core (`data-glide-core`) carries the lens. It is sized to the destination and never scaled.
    - On the next frame it reads the highlight's running CSS `transform` transition. A chip row moves its highlight one render later.
    - It replays that transition's keyframes and timing on the core and fades the core in and out with the glide (0 → 1 → 1 → 0).
    - Cancelled with the glide, a hold or a newer glide.
  - The lift profile (`liftFrames`, `LIFT_*`) is removed. The bar's glide is the chip glide (slide and stretch, lift ≤ 1.06), so the drop stays inside the bar.
  - `SETTLE_MS` (480 ms) times the release.
- **`src/components/ui.js` and `src/App.js`:** the chip row and the bar render the core right after their highlight. The chip lens map attaches to the core.
- **`src/components/DockRefraction.js`**
  - The bar uses `DROP_ZOOM` (`DOCK_DROP_ZOOM` removed).
  - With `clear` (no dispersion), `LensFilter` bends the backdrop once. Three channels screened back together are exact only on an opaque backdrop; inside the bar's translucent layer they came out grey (0.12 white → about 38% grey).
- **`src/App.css`**
  - SVG lens only on the core during a slide, and on the bar's drop only while held or settling (unscaled).
  - The stretched drop drops its own backdrop filter while the core is on: a backdrop filter beneath the lens also turned it grey.
  - The held drop no longer swells.
  - Core styles: hidden at rest, clipped to the pill, and `display: none` with reduced transparency, forced colours or more contrast.
- **`CLAUDE.md`:** the dock convention records the core rule.

## Tests

- New `src/lib/glideCore.test.js`:
  - the core copies the slide's keyframes and timing at the destination size, with no `scale` anywhere;
  - it switches off when the glide ends or is replaced;
  - with no slide or no core, the glide still plays.
- `dockGlide.test.js` (the drop stays inside its row) and `dockHold.test.js` (`SETTLE_MS`) updated.
- Full Jest suite, `tsc --noEmit` and the strict build: see the PR's validation for this head.
- Playwright on the built app (430×932, light and dark, paused frames):
  - Chip glide Expenses → Transfers: no grey blob at 40–380 ms. The elongated clear drop has a magnifying core.
  - Bar glide Wallet → Transactions: no grey core.
  - Hold, slide and release: the drop keeps its size and stays inside the bar.

## Data and security

- None: presentation only.

## Rollback

- Revert the commit.

## Remaining gates

- Hosted CI and review.
- Production deploy after merge.
- Android sees it after its next build.
- Real-finger feel on a phone is unchecked.
- Safari and the iPhone app have no SVG backdrop lens and are unchanged.
