# Realistic companion pictures (Aries)

2026-12-23. Branch `feat/realistic-mascots-20261223`, from MOVO 2.0 (#504). Not merged, and nothing in the app uses it yet.

## Request

The owner asked for the 3D mascots to look hyper realistic and cute, "using C++". The language does not make a picture look real; the renderer does. Cycles, the renderer inside Blender, is written in C++ and follows real light paths. A phone cannot do that on every frame, so the pictures are made here.

## What was added

- `scripts/mascot-rig/scene.mjs` writes one posed character from the live model: skin, horns, eyes and scarf paths.
- `scripts/mascot-rig/portrait.py` grows the coat hair by hair, winds the wool into locks, knits the scarf from yarn paths, adds lashes and clear-fronted eyes, and renders it.
- [Aries at full size](evidence/2026-12-23-realistic-mascots/aries.webp): 1600 x 1600, up to 256 samples, 14 minutes on this machine with three threads.

All of it is MOVO's own character and generated code. No outside model, texture or picture is used.

## Found while checking

Pale specks showed in one pupil. Moving a lamp and hiding the wool from reflections changed nothing. Hiding objects in groups showed that 459 face hairs grew from skin inside the eyeball and came out through the iris. Hair no longer starts inside an eye.

## Limits

- Only Aries is tuned, and it awaits the owner's review. The other eleven are exported but not checked. Scales, shells, manes and the two paired characters need their own look.
- These are still pictures. The live 3D companion stays the one that moves and responds to touch, and it looks simpler. Showing both side by side in the app would make them look like two different characters, so the live picture set is not replaced.
- No app file, bundle size or setting changes in this commit.

## Rollback

Delete the two scripts, the README section and the evidence picture.

## Redesign after the plush zodiac (started, then parked)

The owner asked for visible fingers, toes and paws, with MOVO's own plush zodiac pictures as the reference, and then asked to pause this work so that MOVO 2.0 can go first. MOVO 2.0 ships with its current companions. This branch keeps the unfinished redesign.

- [Aries and Leo beside the reference](evidence/2026-12-23-realistic-mascots/redesign-aries-leo.webp). Both are real animals now: Aries stands on four two-toed hooves, Leo sits with four toes on each paw.
- `kit.js` holds the drawing tools, `parts.js` the paws, hooves, hands, face, bow and bandana, `standing.js` and `sitting.js` the two animals, and `guardians.js` one recipe per sign.
- `classic.js` is the previous design. It stands in for the ten signs that have no recipe yet, and goes away with the last one. The new eyes and coat also change how those ten look.

### Not finished

- Ten signs still need their recipe: Taurus, Gemini, Cancer, Virgo, Libra, Scorpio, Sagittarius, Capricorn, Aquarius and Pisces.
- `rig.test.js` fails 21 of its 30 tests on this branch. The tests are unchanged:
  - Eleven signs fail "bounded skin" because hair now also grows on the new wool, mane and cloth finishes, which that test does not allow yet.
  - Aries at full detail has 61,417 triangles against the limit of 50,000 and must be made lighter.
  - Nine signs fail the stored light check, because the Blender light must be worked out again once the shapes are final.
- Hats, held items, widget pictures, card art and the Blender portrait still follow the old shapes.

Do not merge this branch until those are done. Rollback: revert the commit; nothing else depends on it.
