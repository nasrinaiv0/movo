# 2026-12-15 — The bottom bar's glass lens across MOVO, with no rim

Owner request, 2026-12-15: "Apply these DockRefraction.js effects across movo with no rim. Think deeper where it should be placed."

## Placement

The lens only shows where busy content moves behind a nearly clear surface, and its flat centre has no blur. So it
belongs on floating controls over moving content, not on surfaces that carry text.

- **Header utility capsule** (search, notifications, settings) on Home, Wallet, Transactions and Menu: always on. It
  is a clear capsule with no fill, shadow or rim. The scenery, the hanging holiday ornaments and the list scrolling
  beneath bend at its rounded edge.
- **Chip-row selection** (filters, ranges, sort, everywhere `Chips` is used): only while it moves. It stretches,
  lifts above the labels as a clear lens and settles behind the new chip, like the bottom bar's highlight. While the
  lens passes, the chosen label uses the normal text colour so it stays readable.
- **Already done (#449):** the bottom bar and its gliding highlight.
- **Left out on purpose:**
  - Cards, sheets, dialogs and fields are page content or sit over a dimmed scrim, and their text needs a solid
    surface.
  - The chat composer, toast, "Log this payment?" and the sync indicator carry text over the page and need their
    frost. A lens would either be erased by the blur or cost legibility.
  - The desktop side rail is attached to the screen edge with square corners, so it has no edge to bend.
  - The Home period filter is opaque and set into the balance card.

## Code

- `src/components/DockRefraction.js`:
  - `lensGeometry(w, h, density, refraction, radius)` handles any rounded rectangle. With radius = h/2 (the
    default) it gives exactly the original capsule; a test checks this.
  - The rasterized map is capped at 600k device pixels. The bottom bar's map is unchanged.
  - Outside the map, the filter passes the backdrop through unbent (a flat mid-grey layer), so a highlight still
    growing to its new width never shows a gap.
  - New `LensContext`, provided by `App.js` as `webGlass && prefs.glass`.
  - New `useLiquidLens(ref, { enabled, size })`:
    - builds the map from the element's watched size, or from a size the caller already knows;
    - each instance gets a unique filter id;
    - once the map exists, the element gets `data-lens` and `--lens-filter: url(#…)`, and CSS decides when to
      apply it.
- `src/lib/dockGlide.js`: `glideHighlight(el, from, to)` is the generic glide. `glideDockPill` now uses it.
- `src/components/ui.js`:
  - new `UtilityGroup`, used by `HeaderActions` and by Home's capsule (`src/screens/Home.js`);
  - `Chips` builds the lens from the measured selection size and glides on a change of value.
- `src/App.css`: new final block. The lens applies only under `@supports (backdrop-filter: url())` with Liquid
  Glass on. With reduced transparency, forced colours or more contrast, the chip highlight stays solid and behind
  the labels.

## Data, security and rollback

- No data, network, database, permission or text change. Purely visual.
- Rollback: revert this commit.

## Validation

- Jest:
  - the capsule radius reproduces the original lens;
  - rounded rectangles bend only along their edge;
  - large maps are bounded;
  - the generic glide stays off in tests.
- Full suite: 326 suites, 2,280 tests. `tsc --noEmit`, strict build and the documentation gate pass locally.
- Playwright (Chromium 430×932, light and dark):
  - the capsule's computed `backdrop-filter` is `url(#movo-lens-…)`, with no shadow and a transparent fill;
  - Transactions chip row at 90 ms: `is-gliding`, `z-index: 2`, `url(#…) saturate(1.35)`, `scale ≈ 1.24 1.06`;
    it settles to `z-index: 0`;
  - screenshots show the ornament bending at the capsule edge and a readable label through the chip lens.

## Remaining gates

- Hosted CI and the Vercel production build after merge.
- Android shows it after its next app build. The iPhone app and Safari are unchanged by design.
