# 2026-12-04 — Liquid Glass: welcome lens and glass light

## Purpose

The owner shared a public "Liquid Glass Artifact" and asked to use it for MOVO. That artifact describes itself as a WebGL2 port of a third party's liquid-glass screens. It has no licence and ships about 270 third-party sticker images, mascots, wordmarks and videos, so **none of its code or files were copied**. CLAUDE.md forbids third-party art, and App Store rendering must pass `assetRights.js`. The owner chose "Both" of the original versions offered instead:

1. **Welcome lens:** a drop of liquid glass on the MOVO guide's first step, bending Aries and a field of money things.
2. **Glass light:** Liquid Glass surfaces (cards, sheets, the dock and buttons) catch the light with a rim, a sheen and a lower edge.

Everything is written for MOVO: the shader, the drift and the drawings.

![Welcome lens, light and dark](2026-12-04-liquid-glass-lens.png)

## 1. Welcome lens (`src/components/GlassLens.js`, `GlassLens.css`)

### What it draws
- **Field:** cards, coins, receipts, a sprout, bars, a pie, a calendar and a sparkle, drawn with Canvas 2D in code. They are placed with a fixed seed, so the field is identical every time. Aries comes from `lib/ariesArt.js` (`ariesDocument('hello')`). No image files are loaded.
- **Lens:** one WebGL 1 pass. The field is uploaded once as a texture, then bent through a glass dome:
  - slightly magnified at the centre, bent more towards the rim;
  - a very faint colour split right at the edge;
  - a thin rim light, an upper sheen, a soft accent caustic low in the drop, and a shadow just outside it.

### Motion and fallbacks
- **Motion:** one slow drift, 17 s across and 12 s down, with no bounce. It starts centred over Aries and never leaves the stage (`lensAt`, unit-tested).
- **Pausing:** the loop pauses off screen (IntersectionObserver), in the background (`visibilitychange`), and when the guide moves on. Reduced motion (`canAnimate()`) draws the lens at rest.
- **Fallback:** a still CSS drop over Aries stands in when WebGL is missing, the shader fails or the context is lost. Tests use it too, because jsdom has no canvas. It has a rim, a sheen, a light blur, and no blur under reduced transparency.
- **Accessibility:** the lens is decorative (`aria-hidden`). The step's title and text stay in the caption, and the tap areas for Previous and Next are unchanged.

### Guide changes (`FeatureTour.js`)
- The welcome step shows the lens instead of the Home screenshot. Every other step is unchanged.
- The step's narration and caption are unchanged, so `scripts/tutorial-guide/steps.cjs` still matches.

## 2. Glass light (`src/App.css`, last block)

Liquid Glass surfaces now catch the light like the lens:
- a thin rim along the top edge (`--glass-rim`);
- a soft sheen that fades a few pixels down (`--glass-sheen`, an inset shadow, so content and backgrounds are untouched);
- a faint lower edge (`--glass-floor`).

### Where it applies
- The block re-declares only the shared glass shadows, with the same selectors as the rules it extends: cards, account rows, sheet cards, NasrinAI bubbles, the dock and sheets. Buttons get it through `--btn-shadow`.
- Surfaces with their own shadow keep it: bank cards, solid detail sheets, selected chips.
- Tablet and desktop sheets keep their elevation.

### Settings and accessibility
- It applies only with Glass on. Dark mode uses lower strengths. Reduced transparency removes the sheen.
- On plain white surfaces in light mode the effect is faint by design. It shows over scenery and in dark mode.

![Glass light on a card, before (top) and after (bottom), dark](2026-12-04-liquid-glass-light.png)

## Tests

- `GlassLens.test.js`:
  - the CSS fallback renders hidden from assistive technology;
  - the lens rests in the centre when still;
  - the drift stays inside the stage and moves under 1.5 px per frame;
  - a tiny stage still gets a usable lens.
- `FeatureTour.test.js`:
  - the welcome step shows the lens in light and dark;
  - the screenshot checks moved to the next step;
  - a new test keeps covering a whole-screen screenshot (the `done` step).
- `assetRights.test.js`: under the App Store asset policy the welcome step shows the lens, which loads no bundled image.
- Full Jest suite, `tsc --noEmit` and the strict build (`CI=true react-scripts build`).
- Checked in Chromium (Playwright, 430×932): WebGL mode is active in light and dark, the drift moves, and the console shows no errors from the lens. Home was compared before and after in light and dark.

## Data and security

- No data, API, permission, storage or preference changes, and no new network requests.
- The lens draws only local, generated art. It never reads records, and the field holds no user data.

## Rollback

Revert this commit. The guide's welcome step returns to its screenshot and glass surfaces return to their previous shadows.

## Remaining release gates

- Check the lens on a physical iPhone and an Android phone, in the installed apps' WebViews.
- Check that the field looks right in `build:app-store`, where it is code-drawn art.
