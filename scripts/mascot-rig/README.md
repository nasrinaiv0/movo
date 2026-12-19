# MOVO character sources

The active character patterns live in `src/companion/rig`. The older `rig.cjs` prototype is independent. Build with the pinned Node version after the repository install. All destinations below must be new, except that Blender can add different characters to an existing folder. Work outside production assets.

```sh
node scripts/mascot-rig/export.mjs ../models
blender -b --factory-startup --python-exit-code 1 -P scripts/mascot-rig/hero.py -- ../models/aries.glb ../posters 840 360
python3 scripts/mascot-rig/poses.py ../poses --esbuild /path/to/esbuild
python3 scripts/mascot-rig/poses.py ../atlas --esbuild /path/to/esbuild --widgets
python3 scripts/mascot-rig/poses.py ../film --esbuild /path/to/esbuild --film
```

The Blender 4.3 script reconstructs the skin, Cycles materials, armature, lighting, camera, action library and transparent render. For builds without OpenImageDenoise, append `--without-oidn` for the compositor's bilateral filter. The optional fifth argument after the GLB path, output directory, size and sample count is an action name such as `waving`. The poster and editable project are review artifacts. The application never downloads them.

The last three commands need Python 3.10+, Playwright with Chromium, esbuild and ffmpeg with libwebp and libx264. Use `--chromium /path/to/chromium` to select an installed binary. The context runs offline. Inspect both poses and motion, then copy only the approved WebPs to `src/assets/companion/`. Each fallback wave is two seconds and plays once. The small still images are also suitable for native widget timelines. Fixed widget atlases go in `src/assets/widget/`. Run `python3 scripts/companion/widget_resources.py` after staging them. Widget code must never start WebGL.

## Rendering choices

The web app and its Capacitor hosts share Three.js. The direct renderer avoids another framework, uses a skinned mesh with procedural fabric shading and a separate contact shadow, and allocates small 3D props for the active gesture only. Geometry detail and backing resolution are bounded. Rendering runs only in a visible foreground view with animation enabled and no system conservation signal. Its resting cadence is capped. Strict motion settings, deferred startup, unavailable acceleration and context loss all have drawing fallbacks. Changing an expression reuses the same rig. A sign or material change releases the old renderer. No financial amounts, transaction text, images or user names enter a shader or asset URL.

React Three Fiber would add a second scene lifecycle. RealityKit would require separate implementations for web and Android. A Rive or pre-rendered only implementation would lose continuous pointer tracking and skin articulation. Local GLB exports retain the editable skeleton and 11 primary motion clips. Runtime props, procedural shading and interactive eye direction are evaluated separately. No global animation process runs for widgets. Keep a physical device pass for GPU cost, background transitions, battery and heat before any default change.
