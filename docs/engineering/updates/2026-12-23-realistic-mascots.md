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
