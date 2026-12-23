# MOVO character sources

The active character patterns live in `src/companion/rig`. The older `rig.cjs` prototype is independent. Build with the pinned Node version after the repository install. All destinations below must be new, except that Blender can add different characters to an existing folder. Work outside production assets.

```sh
# 1. Light: Blender works out the soft light for the live model
node scripts/mascot-rig/solids.mjs ../solids
blender -b --factory-startup --python-exit-code 1 -P scripts/mascot-rig/light.py -- ../solids ../light
# 2. Pictures from the live model
python3 scripts/mascot-rig/poses.py ../poses --esbuild /path/to/esbuild
python3 scripts/mascot-rig/poses.py ../atlas --esbuild /path/to/esbuild --widgets
python3 scripts/mascot-rig/poses.py ../film --esbuild /path/to/esbuild --film
# 3. Review only: an editable Blender project with real hair and a path-traced picture
node scripts/mascot-rig/export.mjs ../models
blender -b --factory-startup --python-exit-code 1 -P scripts/mascot-rig/hero.py -- ../models/aries.glb ../posters 840 256
```

## How Blender and three.js share the work

Three.js draws and moves the companion on the phone. Blender does the part a phone cannot do every frame. `solids.mjs` writes each character's surface with its arms down and up, for the full and the light model. `light.py` runs Cycles over both poses and stores one byte per point: how much soft light reaches it. Copy the results to `src/assets/companion/light/`. The model multiplies its own lighting by them, which gives real contact shadow under the chin, between curls and around the scarf. **Run step 1 again after any change to `pattern.js`, `form.js` or the point counts in `mesh.js`.** `rig.test.js` fails when the number of points no longer matches. It cannot notice a part that only moved. In the app a missing, late or outdated file is ignored and the model estimates its own shade.

`hero.py` rebuilds the skin, materials, armature, action library and lights in Blender 5 with real hair (`--no-hair` skips it, `--without-oidn` is for builds without OpenImageDenoise). It uses the app's tone curve and camera, so it is the reference for tuning the live lights. The optional fifth argument after the GLB path, output directory, size and sample count is an action name such as `waving`. The picture and the project are review artifacts. The application never downloads them.

The second step needs Python 3.10+, Playwright with Chromium, esbuild and ffmpeg with libwebp and libx264. Use `--chromium /path/to/chromium` to select an installed binary and `--signs aries leo` to run several groups at once. The context runs offline. Inspect both poses and motion, then copy only the approved WebPs to `src/assets/companion/`. Each fallback wave is two seconds and plays once. The small still images are also suitable for native widget timelines. Fixed widget atlases go in `src/assets/widget/`. Their tile size (256) is shared with `WidgetArt.java` and `Widgets.swift`, so change all three together. Run `python3 scripts/companion/widget_resources.py` after staging them. Widget code must never start WebGL.

## Realistic portraits

`scene.mjs` writes one posed character. `portrait.py` grows its coat and renders it with Cycles, Blender's path tracer, which is written in C++.

```sh
node --no-warnings scripts/mascot-rig/scene.mjs ../scene aries welcome 1.33
python scripts/mascot-rig/portrait.py ../scene/aries-welcome.json ../aries.png --size 1600 --samples 256
```

It adds what the live model cannot draw on a phone: single hairs that follow the body, locks of wool, lashes, a scarf knitted from real yarn paths, and eyes with a dished iris behind a clear front. Use `--seconds` for a quick draft and `--crop` to look at one part. A full-size picture takes about a quarter of an hour on four processor cores.

It is a picture tool. It does not run in the app, and the app does not download its output. The live 3D companion stays the only one that moves and responds to touch. The settings have been tuned on Aries only. Check scales, shells, manes and paired characters by eye before using them for another sign.

## Rendering choices

The web app and its Capacitor hosts share Three.js. The direct renderer avoids another framework, uses a skinned mesh with procedural fabric shading and a separate contact shadow, and allocates small 3D props for the active gesture only. Geometry detail and backing resolution are bounded. Rendering runs only in a visible foreground view with animation enabled and no system conservation signal. Its resting cadence is capped. Strict motion settings, deferred startup, unavailable acceleration and context loss all have drawing fallbacks. Changing an expression reuses the same rig. A sign or material change releases the old renderer. No financial amounts, transaction text, images or user names enter a shader or asset URL.

React Three Fiber would add a second scene lifecycle. RealityKit would require separate implementations for web and Android. A Rive or pre-rendered only implementation would lose continuous pointer tracking and skin articulation. Local GLB exports retain the editable skeleton and 11 primary motion clips. Runtime props, procedural shading and interactive eye direction are evaluated separately. No global animation process runs for widgets. Keep a physical device pass for GPU cost, background transitions, battery and heat before any default change.
