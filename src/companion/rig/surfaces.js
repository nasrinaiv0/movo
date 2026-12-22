/*
 * What each part of a companion is made of. Lengths are millimetres in rest space. Everything is matte: a companion
 * should look soft to touch, never like polished plastic.
 *   fur    pile length; 0 draws a plain surface with no fur layers
 *   curl   how far a strand corkscrews on its way up
 *   grain  strands per millimetre
 *   clump  how strongly strands gather into tufts
 *   comb   how far the tips fall with gravity
 *   kind   detail drawn on the skin itself: 1 horn, 2 leather, 3 knit, 4 eye, 5 fish scales
 */
export const surfaces = {
  wool: { fur: 2.5, curl: 1, grain: .66, clump: .5, comb: .05, rough: .95 },
  mane: { fur: 1.9, curl: .1, grain: .9, clump: .2, comb: .3, rough: .92 },
  coat: { fur: .95, curl: .05, grain: 1.25, clump: .05, comb: .3, rough: .9 },
  velour: { fur: .7, curl: .05, grain: 1.35, clump: 0, comb: .2, rough: .9 },
  felt: { fur: .8, curl: .1, grain: 1.2, clump: .05, comb: .2, rough: .9 },
  knit: { fur: .7, curl: .5, grain: 1, clump: .1, comb: 0, rough: .95, kind: 3 },
  shell: { rough: .84 },
  scale: { rough: .84, kind: 5 },
  satin: { rough: .84 },
  horn: { rough: .84, kind: 1 },
  suede: { rough: .84, kind: 2 },
  nose: { rough: .7 },
  metal: { rough: .46, metal: 1 },
  ink: { rough: .85 },
  glass: { rough: .5, kind: 4 },
};

// One tileable volume of strands: R is the distance to the nearest strand's core, G is that strand's own random number.
// Sampling it at the skin's rest position keeps every hair attached while the character moves.
export const GRAIN = 48;
const CELLS = 16;
let volume;
export function strands() {
  if (volume) return volume;
  let seed = 20261222;
  const random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const cores = Array.from({ length: CELLS ** 3 }, () => [.15 + .7 * random(), .15 + .7 * random(), .15 + .7 * random(), random()]);
  volume = new Uint8Array(GRAIN ** 3 * 2);
  const step = CELLS / GRAIN;
  for (let z = 0, at = 0; z < GRAIN; z++) for (let y = 0; y < GRAIN; y++) for (let x = 0; x < GRAIN; x++, at += 2) {
    const px = (x + .5) * step, py = (y + .5) * step, pz = (z + .5) * step;
    const cx = Math.floor(px), cy = Math.floor(py), cz = Math.floor(pz);
    let best = 9, own = 0;
    for (let k = -1; k < 2; k++) for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) {
      const core = cores[((cz + k + CELLS) % CELLS * CELLS + (cy + j + CELLS) % CELLS) * CELLS + (cx + i + CELLS) % CELLS];
      const d = (cx + i + core[0] - px) ** 2 + (cy + j + core[1] - py) ** 2 + (cz + k + core[2] - pz) ** 2;
      if (d < best) { best = d; own = core[3]; }
    }
    volume[at] = 255 * Math.max(0, 1 - Math.sqrt(best) / .92);
    volume[at + 1] = 255 * own;
  }
  return volume;
}
