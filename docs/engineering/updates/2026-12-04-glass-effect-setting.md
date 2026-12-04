# 2026-12-04 — Glass effect: an optional switch in Settings

## Purpose

The owner asked to keep the Liquid Glass lens and glass light out of the general UX work (#378) and ship them separately, as something each person can turn on or off in Settings. The native iOS Liquid Glass bars are unaffected. The owner chose:
- **a Settings switch only** (no owner-console control, no database change);
- **off by default.**

![The Glass effect switch in Settings → Appearance](2026-12-04-glass-effect-setting.png)

## What the switch does

Settings → Appearance → Liquid Glass → **Glass effect** (preference `glassEffect`, default `false`):

1. **Glass light** (`src/App.css`, last block). The root gains the class `glass-fx`. Liquid Glass cards, account rows, sheet cards, NasrinAI bubbles, the dock, sheets and buttons then get:
   - a thin rim along the top edge (`--glass-rim`);
   - a soft sheen that fades a few pixels down (`--glass-sheen`);
   - a faint lower edge (`--glass-floor`).

   These are inset shadows only. Dark mode uses lower strengths, reduced transparency drops the sheen, and surfaces with their own shadow keep it.
2. **Welcome lens** (`src/components/GlassLens.js`, `GlassLens.css`). The MOVO guide's first step shows a drop of liquid glass drifting slowly over Aries and a field of money things drawn in code, instead of the Home screenshot. It uses WebGL 1, with a still CSS drop when WebGL is missing, on context loss, in tests and under reduced motion (`canAnimate()`). It pauses off screen and in the background. It is decorative (`aria-hidden`); the caption, narration and Next/Back are unchanged.

![Welcome lens, light and dark](2026-12-04-glass-effect-lens.png)
![Glass light on a card, before (top) and after (bottom), dark](2026-12-04-glass-effect-light.png)

### Rules
- The switch needs Liquid Glass. With Liquid Glass off, the switch shows off and disabled ("Turn on Liquid Glass first"), and neither the class nor the lens appears. The saved choice comes back when Liquid Glass is turned on again.
- **Native iOS glass is untouched.** The installed iPhone app's native top bar and dock (`ios/App/App/GlassChrome.swift`, mirrored by `lib/nativeChrome.js`) do not read this preference, so they keep their system Liquid Glass whatever the setting.
- The preference is per person: it follows the guest/owner preference snapshot, syncs through the existing `user_preferences` row like the other appearance settings, and is on the appearance allowlist for the shared compatibility key (`lib/ownerPreferences.js`).
- Original work only. The third-party artifact the owner first shared was unlicensed, so none of its code or files were used. The field and Aries are generated in code; no image is loaded (checked under the App Store asset policy).

## Files
- `src/App.js`: `glassEffect: false` in `DEFAULTS`, the `glass-fx` root class, and `glassEffect` passed to both `FeatureTour` uses (first run and guide replay).
- `src/screens/Settings.js`: the switch in the Liquid Glass card.
- `src/components/FeatureTour.js`: the `glassEffect` prop (default `false`) gates the lens on the welcome step.
- `src/components/GlassLens.js`, `GlassLens.css`, `GlassLens.test.js`: the lens, restored from the work removed in #378.
- `src/lib/ownerPreferences.js`: `glassEffect` added to the appearance keys.
- `src/App.css`: the gated "Glass effect" block.
- `src/i18n/catalog/zzzz-glass-effect-20261204.js` and the rebuilt locales: three new strings in all 12 languages.

## Tests
- `App.test.js`, new test "the Glass effect is off by default, needs Liquid Glass and can be switched on and off":
  - off by default, with no `glass-fx`;
  - switching it on saves `glassEffect: true` and adds the class;
  - turning Liquid Glass off removes the class and disables the switch;
  - turning Liquid Glass back on restores the class;
  - switching it off saves `false`.
- `FeatureTour.test.js`: by default the welcome step keeps its screenshot (the existing test is unchanged). With `glassEffect` the welcome step shows the decorative lens in dark and the next step returns to screenshots.
- `assetRights.test.js`: under the original-only asset policy the lens loads no image.
- `GlassLens.test.js`:
  - the CSS fallback renders hidden from assistive technology;
  - the lens rests in the centre when still;
  - the drift stays inside the stage and moves under 1.5 px per frame;
  - a tiny stage still gets a usable lens.
- Full Jest suite (297 suites, 2016 tests), `tsc --noEmit` and the strict build (`CI=true react-scripts build`) pass.
- Checked in Chromium (Playwright, 430×932): the root class is `glass-on` with the switch off and `glass-on glass-fx` with it on. The switch renders in the Liquid Glass card.

## Data and security
- No database, API, permission or network change. One new appearance preference, stored and synced like `glass` and `clarity`.
- The lens draws only local, generated art and never reads records.

## Rollback
Revert this commit. The switch, class and lens disappear. A saved `glassEffect` value is then ignored.

## Remaining release gates
- Check the lens and glass light on a physical iPhone and an Android phone, in the installed apps' WebViews. Confirm that the native iPhone bars look the same with the switch on and off.
- Check the field in `build:app-store`, where it is code-drawn art.
