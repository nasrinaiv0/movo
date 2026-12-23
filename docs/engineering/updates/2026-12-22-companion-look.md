# MOVO 2.0: a new look for the 3D companions

Claude · [#504](https://github.com/nasrinaiv0/movo/pull/504) · 22 December 2026 · Draft, not merged, deployed or released

> **2026-12-23:** the owner moved the 3D companions out of #504. They are parked in draft [#516](https://github.com/nasrinaiv0/movo/pull/516). See [what #504 shows instead](2026-12-23-plush-mascots-and-app-icon.md).

The owner asked for 3D companions that are cuter, more normal, less bloated and not shiny, and for Blender and three.js to be used together. A picture of a matte vinyl bear was given for style only. The twelve MOVO characters stay original and are still drawn from code. The 3D companion stays optional and off by default.

## What changed

- **Matte.** No surface has a gloss coat any more. The long fur is now a short nap on every body, and Aries has neat curls.
- **Slimmer.** Smaller bodies, clear arms and legs, a small light muzzle, paw pads and one light scarf. Hats, the raincoat and the props were refitted.
- **Friendlier faces.** White eyes with a dark iris and one small highlight, soft brows and an open smile with a tongue.
- **Smoother motion.** Shoulders and hips bend with the body. A change of expression glides over 0.32 seconds instead of jumping. A happy companion sways, and a resting one tilts its head now and then. Reduced motion, battery saving and pause work as before.
- **Light from Blender.** Blender works out how much soft light reaches each point of each character. The app multiplies its live lighting by that, which gives real contact shadow under the chin, between curls and around the scarf. One file of 25 to 48 KB loads per character, 404 KB for all twelve.

## Slow and older phones

- The app measures whether frames arrive on time. A phone that cannot keep up gets less detail, then less fur, then a full-quality still. A phone in Low Power Mode at 30 frames a second does not count as slow.
- While a sheet is open or motion is off, the last 3D picture stays in place instead of switching to another drawing style.
- If the Blender light is missing, late or made for an older shape, it is ignored and the model estimates its own shade.

## Files

| Part | Where |
| --- | --- |
| Shapes, surfaces, shading | `src/companion/rig/pattern.js`, `surfaces.js`, `materials.js`, `mesh.js` |
| Motion | `pose.js`, `glide.js`, `pacing.js` |
| Light | `scripts/mascot-rig/solids.mjs`, `light.py`, `src/companion/rig/light.js`, `src/assets/companion/light/` |
| Pictures | `scripts/mascot-rig/poses.py`, `src/assets/companion/`, `src/assets/widget/`, Android `drawable-nodpi` |
| Review render | `scripts/mascot-rig/export.mjs`, `hero.py` |

Widget pictures are now 256 pixels a side instead of 176. `WidgetArt.java` and `Widgets.swift` cut the same size, so the three must change together. [How to rebuild](../../../scripts/mascot-rig/README.md).

## Checks

- 400 test suites, 3,158 tests. New ones cover shared shoulder and hip movement, stored light for all twelve signs in both detail levels, light that does not fit, gliding between expressions, slow frames and offline storage of the light.
- Typecheck, the website build, and the App Store build with its asset check.
- The widget picture check: 72 poses, 24 cards.
- Home at phone size in light and dark, with and without reduced motion, and with a sheet opened and closed. These captures had settled on the still picture, because this machine is too slow for live drawing. Repeated on a local combination with the iPhone fixes in #515.
- The live companion on Home, with the page given a steady clock so that it ran in slow motion: it stayed live, loaded its light file, and its arm lifted and settled after a tap without a jump.
- The hosted visual checks failed first on `2894dc64`, because `scripts/ui-qa/build.cjs` did not know the `.bin` light files. All 13 of its bundles build again.
- The unsigned iPhone widget extension, with the 256 pixel pictures, compiled on a hosted Mac on `2894dc64`.
- Every character looked at in all six widget poses, in the wave, and in a seven-second film of three of them.

In one dark-mode capture the greeting was drawn black on the dark header. Four more captures of the same case and several related ones were correct, and the page reported white in every one where its colour was read. It was not read in the wrong capture. The cause is not known.

## Not proven here

- Speed, heat and battery on real phones. This machine draws without a graphics chip.
- How the sharper widget pictures look on a real iPhone or Android home screen.

## Rollback

Revert this commit. Saved choices, names and scarf colours keep their values. No data or migration is involved.
