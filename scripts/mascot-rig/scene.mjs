// Write one posed character for portrait.py: its skin, horns, eyes and the paths a knitted scarf follows.
// node scripts/mascot-rig/scene.mjs /new/folder aries welcome 1.33
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { Matrix4, Vector3 } from 'three';
import { sweep } from '../../src/companion/rig/form.js';
import { makeSkin, setLight } from '../../src/companion/rig/mesh.js';
import { palettes, pattern } from '../../src/companion/rig/pattern.js';
import { pose } from '../../src/companion/rig/pose.js';
import { surfaces } from '../../src/companion/rig/surfaces.js';

const [folder, sign = 'aries', action = 'welcome', at = '1.33', lookX = '.25', lookY = '.05'] = process.argv.slice(2);
if (!folder || !Object.hasOwn(palettes, sign)) throw new Error('Usage: scene.mjs <folder> <sign> <action> <seconds>');
const target = resolve(folder);
await mkdir(target, { recursive: true });

// A blank light keeps the model's own shade out of the colours. The path tracer works out the real one.
const draft = makeSkin(sign), points = draft.mesh.geometry.attributes.position.count;
draft.dispose();
const blank = new Uint8Array(12 + points).fill(255);
new Uint32Array(blank.buffer, 0, 2).set([points, 4]);
setLight(sign, blank.buffer);
const model = makeSkin(sign);
pose(model, action, Number(at), Number(lookX), Number(lookY), false);
model.mesh.updateMatrixWorld(true);
const { joints, shapes } = pattern(sign);
const moves = new Map(joints.map(j => [j.id,
  model.bones[j.id].matrixWorld.clone().multiply(new Matrix4().makeTranslation(-j.at[0], -j.at[1], -j.at[2]))]));

const blocks = [], layout = {};
let size = 0;
function put(name, values, width) {
  const data = values instanceof Uint32Array ? values : Float32Array.from(values);
  layout[name] = { type: data instanceof Uint32Array ? 'u4' : 'f4', from: size, count: data.length, width };
  size += data.byteLength;
  blocks.push(Buffer.from(data.buffer, data.byteOffset, data.byteLength));
}

const { geometry } = model.mesh;
const names = joints.map(j => j.id);
const count = geometry.attributes.position.count;
const posed = new Float32Array(count * 3), facing = new Float32Array(count * 3), owner = new Float32Array(count);
const v = new Vector3(), part = new Vector3(), whole = new Vector3();
for (let i = 0; i < count; i++) {
  for (const [source, result, direction] of [[geometry.attributes.position, posed, false], [geometry.attributes.normal, facing, true]]) {
    whole.set(0, 0, 0);
    for (let k = 0; k < 4; k++) {
      const w = geometry.attributes.skinWeight.getComponent(i, k);
      if (!w) continue;
      v.fromBufferAttribute(source, i);
      const move = moves.get(names[geometry.attributes.skinIndex.getComponent(i, k)]);
      part.copy(v)[direction ? 'transformDirection' : 'applyMatrix4'](move);
      whole.addScaledVector(part, w);
    }
    if (direction) whole.normalize();
    whole.toArray(result, i * 3);
  }
  owner[i] = geometry.attributes.skinIndex.getX(i);
}
put('position', posed, 3); put('normal', facing, 3); put('joint', owner, 1);
put('rest', geometry.attributes.position.array, 3); put('color', geometry.attributes.color.array, 3);
put('finish', geometry.attributes.finish.array, 3); put('cloth', geometry.attributes.cloth.array, 3);
put('fur', geometry.attributes.fur.array, 4); put('index', Uint32Array.from(geometry.index.array), 1);

// Horns and scarf again at a much finer resolution. Their surface is a grid, so yarn can follow it.
const ridge = n => t => {
  const w = Math.abs(Math.sin(Math.PI * (t * n + .22 * Math.sin(t * 19))));
  const groove = 1 - Math.pow(1 - Math.min(1, w * 1.25), 2);
  return [.9 + .13 * groove, .5 + .5 * groove];
};
const tubes = shapes.filter(s => s.points && ['horn', 'knit'].includes(s.surface)).map((s, i) => {
  const horn = s.surface === 'horn', sides = horn ? 72 : 48, rows = (s.points.length - 1) * (horn ? 14 : 24);
  const tube = sweep(s.points, { rows, sides, flat: s.flat, face: s.face, cap: s.cap, ridge: horn && s.rings ? ridge(s.rings) : null });
  const move = moves.get(s.joint), place = [], normal = [];
  for (let k = 0; k < tube.position.length; k += 3) {
    place.push(...v.fromArray(tube.position, k).applyMatrix4(move).toArray());
    normal.push(...v.fromArray(tube.normal, k).transformDirection(move).toArray());
  }
  put('tube' + i, place, 3); put('tubeNormal' + i, normal, 3); put('tubeUv' + i, tube.uv, 2); put('tubeShade' + i, tube.shade, 1);
  put('tubeIndex' + i, Uint32Array.from(tube.index), 1);
  return { surface: s.surface, color: s.color, joint: s.joint, sides, rows: rows + 1, caps: 4, length: tube.length, thick: Math.max(...s.points.map(p => p[3])), fringe: !!s.fur, rings: s.rings || 0 };
});
const balls = shapes.filter(s => s.radii && !s.paint && !s.bare && !s.ghost).map(s => ({
  joint: s.joint, surface: s.surface, color: s.color, at: s.at, radii: s.radii, tilt: s.tilt, yaw: s.yaw, roll: s.roll, group: s.group, eye: s.eye || 0, cup: s.cup ?? 1,
}));
const lids = model.lids.map(l => l.toArray());
await writeFile(join(target, `${sign}-${action}.bin`), Buffer.concat(blocks));
await writeFile(join(target, `${sign}-${action}.json`), JSON.stringify({
  sign, action, at: Number(at), palette: palettes[sign], surfaces, lids, tubes, balls, layout,
  joints: joints.map(j => ({ ...j, move: moves.get(j.id).toArray() })),
}));
console.log(sign, action, count, 'points', tubes.length, 'tubes', Math.round(size / 1024), 'KB');
model.dispose();
