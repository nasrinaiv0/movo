# 2026-12-15 — Bottom bar: labels removed; the drop's edge splits colour

## Change

- **Request.** The owner asked "where is the refraction that the color sometimes looks yellow" and "remove the texts".
- **Labels removed.** This reverts the labelled bar from earlier in this PR in `src/App.js`, `src/App.css` and `CLAUDE.md`. The bar returns to icons only, at its earlier size.
- **Colour edge** (`src/App.css`, final block). While the drop moves (`is-gliding`), blurred inset shadows draw a feathered spectral edge: yellow along the top-left and blue along the bottom-right. Their alpha follows `--glide`, so the edge fades in and out with the lens.
  - It is not a hard line, and it is gone at rest.
  - Light and dark have their own strengths.
  - It is turned off under reduced transparency, forced colours or more contrast.
- **Dispersion** (`src/components/DockRefraction.js`).
  - `lensChannels(split, warm)` builds the three colour passes.
  - Moving drops use `DROP_SPLIT` 0.12, with green following red (`warm` 0.6), so bent edges split into yellow and blue.
  - The header capsule and the whole-bar lens keep the original Clarity split.
- **Fix.** When the lift rule was split out in this PR, it had absorbed the glide's base declarations: the dark fill, `box-shadow: none !important` and the backdrop filter. In light theme the lifting drop therefore used the dark fill and could not show any edge. Those declarations are back in the base glide rule; the lift rule only turns the CSS slide off.

## Data and security

- None. This is presentation only.

## Validation

- Full suite: 326 suites, 2,283 tests.
- `tsc --noEmit` and the strict build pass.
- Playwright (light and dark):
  - the computed `box-shadow` is the spectral layers while gliding (it was `none` in light before the fix);
  - screenshots during the glide and at rest.

## Rollback

- Revert the commit.

## Remaining gates

- Hosted CI and review.
- Production deploy after merge.
- Android shows the change after its next app build. The iPhone app keeps its native tab bar.
