// Export reusable, skinned GLBs without fetching external models or uploading artwork.
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { AnimationClip, QuaternionKeyframeTrack, VectorKeyframeTrack } from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { makeSkin } from '../../src/companion/rig/mesh.js';
import { palettes } from '../../src/companion/rig/pattern.js';
import { pose } from '../../src/companion/rig/pose.js';

const EYE = 4;   // the surface kind of an eye in src/companion/rig/surfaces.js
const WHITE = [.93, .91, .88], PUPIL = [.007, .005, .005], DEEP = [.03, .013, .008], IRIS = [.27, .115, .045];

const folder = process.argv[2];
if (!folder) throw new Error('Specify a new directory for the exports.');
const target = resolve(folder);
await mkdir(target, { recursive: false });
globalThis.FileReader ??= class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer();
    this.onloadend?.();
  }
};

// The app's own shader draws the eye. An exported file has only vertex colours, so the open eye is baked into them.
function openEyes({ attributes: { color, cloth, finish } }) {
  for (let i = 0; i < color.count; i++) {
    if (finish.getY(i) !== EYE) continue;
    const radius = Math.hypot(cloth.getX(i), cloth.getY(i) * .94 + .02);
    const light = Math.max(0, Math.min(1, (.3 - cloth.getY(i)) / .92));
    const shade = cloth.getZ(i) < 0 || radius > .77 ? WHITE : radius < .5 ? PUPIL : IRIS.map((c, k) => DEEP[k] + (c - DEEP[k]) * light);
    color.setXYZ(i, ...shade);
  }
}

function sample(model, action) {
  const tracks = [];
  const times = Array.from({ length: 61 }, (_, i) => i / 24);
  const actors = Object.values(model.bones);
  const keys = actors.map(() => ({ quaternion: [], position: [], scale: [] }));
  for (const t of times) {
    pose(model, action, t, .25, .05, action === 'welcome');
    actors.forEach((bone, i) => {
      for (const [name, samples] of Object.entries(keys[i])) {
        samples.push(...bone[name].toArray());
      }
    });
  }
  actors.forEach((bone, i) => {
    for (const [name, samples] of Object.entries(keys[i])) {
      const Track = name === 'quaternion' ? QuaternionKeyframeTrack : VectorKeyframeTrack;
      const channel = new Track(bone.name + '.' + name, times, samples).optimize();
      tracks.push(channel);
    }
  });
  return new AnimationClip(action, 2.5, tracks);
}

for (const sign of Object.keys(palettes)) {
  const model = makeSkin(sign);
  openEyes(model.mesh.geometry);
  const animations = ['welcome','waving','celebrate','sleeping','listening','speaking','thinking','happy','sad','saving','dancing']
    .map(action => sample(model, action));
  pose(model, 'welcome', 1, 0, 0, false);
  // The shader's physical finish is rebuilt from this attribute in Blender.
  const bytes = await new GLTFExporter().parseAsync(model.mesh, { binary: true, animations, trs: true });
  await writeFile(join(target, sign + '.glb'), new Uint8Array(bytes), { flag: 'wx' });
  console.log(sign, model.mesh.geometry.index.count / 3, 'triangles', bytes.byteLength, 'bytes');
  model.dispose();
}
