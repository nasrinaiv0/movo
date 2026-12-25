# Galaxy mascots chase a paper plane (2026-12-25)

Branch `ui/galaxy-mascots-20261225`. Owner requests of 25 December: improve the existing galaxy mascots, no 3D models, follow the way the owner's Vayad fox chases its plane, use C++ for the motion, and replace the pencil and pause buttons on Home by the pop-up that the drawn Aries has.

## What changed

- **The chase.** All twelve characters watch a paper plane, run after it, turn with it at both sides and stand still again. It plays in the mascot picker (new first expression, Run) and, for a galaxy mascot on Home, after a tap and now and then by itself. On Home the character stays at its place while the plane circles it; the header keeps its size.
- **C++ motion engine** (`motion-engine/galaxy.cpp`, 31 KB of WebAssembly). It works out the plane's path, the steps, the body, cape and hair and answers with triangles. `src/lib/galaxyStage.js` draws them with WebGL 2. Pictures, buttons, text and everything else stay as they were.
- **The drawings are the existing ones.** `scripts/galaxy-mascots/build.py` cuts the jumping pose into body, front hem and one leg (`galaxy-parts-*.webp`); `finish.py` removes the faint haze around some drawings, paints the closed eyes for the blink from each face's own colours, and makes one small picture for the picker's grid. The grid needs 252 KB instead of about 4.9 MB.
- **Pop-up on Home.** The pencil and pause circles are gone. A tap shows the month's message and "Change mascot", the same `MascotBubble` that the drawn Aries uses. "Pause animation" stays in Settings.
- **Removed:** the old 3D ram (`src/lib/ramScene.js`, `public/mascot/`), which nothing loaded any more. `three` stays for the jade cards.

## Rules it keeps

- Galaxy mascots stay part of Platinum. Everyone else keeps the drawn Aries.
- The canvas exists only while a chase is visible and is given back afterwards. Nothing runs with "Pause animation", reduced motion, a hidden page or a stage that is scrolled away.
- Without WebAssembly or WebGL 2 (for example iPhone Lockdown Mode), or when the graphics are lost, the still character is shown; on Home it hops as before.
- The security header is unchanged: `'wasm-unsafe-eval'` was already allowed for the receipt scanner.

## Working on it

`node motion-engine/build.cjs` compiles the engine into `src/lib/galaxyEngine.generated.js` (needs clang and wasm-ld). A test fails when the two do not belong together.

## Checks

- `src/lib/galaxyEngine.test.js`: every sign stays on the stage, the plane never crosses the face, a planted foot keeps its spot, and Home starts and ends exactly on the still drawings.
- `src/components/GalaxyMascots.test.js`: pop-up, picker, pausing, plan limits.
- `scripts/ui-qa/galaxy.cjs`: six screen sizes without WebGL, then the engine on Home and in the picker, releasing the canvas and lost graphics.
- Not tried on a real iPhone or Android phone. Frame rate there is not measured.

## Rollback

Revert the pull request. No data, setting or database change is involved. A saved mascot choice stays valid.

## Status of earlier work

#523 (gliding choices, stock prices) was merged as `904ed70a` and is live since 25 December, 06:37 UTC. Apple accepted version 1.0 build 1.0.31 for internal TestFlight the same day.
