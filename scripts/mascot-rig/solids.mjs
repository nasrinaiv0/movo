// Write each companion's posed surface as plain numbers, so Blender can work out how light reaches every point of it.
// node scripts/mascot-rig/solids.mjs <new folder> [sign...]
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { Vector3 } from 'three';
import { makeSkin } from '../../src/companion/rig/mesh.js';
import { palettes } from '../../src/companion/rig/pattern.js';
import { pose } from '../../src/companion/rig/pose.js';

const [folder, ...only] = process.argv.slice(2);
if (!folder) throw new Error('Specify a new directory for the surfaces.');
const target = resolve(folder);
await mkdir(target, { recursive: false });
// Arms down and arms up. The average keeps a raised arm from leaving a dark patch behind on the body.
const POSES = [['welcome', 3], ['celebrate', .75]];

for (const sign of Object.keys(palettes).filter(id => !only.length || only.includes(id))) {
  for (const low of [false, true]) {
    const model = makeSkin(sign, { low });
    const { position, color } = model.mesh.geometry.attributes, index = model.mesh.geometry.index.array;
    const v = new Vector3(), points = [];
    for (const [action, t] of POSES) {
      pose(model, action, t, .28, .13, false);
      model.mesh.updateMatrixWorld(true);
      model.mesh.skeleton.update();
      for (let i = 0; i < position.count; i++) { model.mesh.getVertexPosition(i, v); points.push(v.x, v.y, v.z); }
    }
    const head = Uint32Array.of(position.count, index.length, POSES.length);
    const parts = [head, Uint32Array.from(index), Float32Array.from(points), Float32Array.from(color.array)];
    await writeFile(join(target, `${sign}-${low ? 'low' : 'full'}.solid`), Buffer.concat(parts.map(p => Buffer.from(p.buffer))), { flag: 'wx' });
    console.log(sign, low ? 'low' : 'full', position.count, 'points');
    model.dispose();
  }
}
