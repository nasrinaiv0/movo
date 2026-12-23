import {
  Bone, BufferAttribute, BufferGeometry, Color, InstancedBufferAttribute, InstancedBufferGeometry, Matrix4, Skeleton, SkinnedMesh, Vector2, Vector3,
} from 'three';
import { pattern } from './pattern.js';
import { blend, distance, ellipsoid, outward, sphere, sweep } from './form.js';
import { surfaces } from './surfaces.js';
import { furMaterial, skinMaterial } from './materials.js';

const MAX_LAYERS = 48;
const tint = hex => new Color('#' + hex);

// Rings on a horn: a narrow groove between broad, slightly uneven swells.
const ridge = count => t => {
  const w = Math.abs(Math.sin(Math.PI * (t * count + .22 * Math.sin(t * 19))));
  const groove = 1 - Math.pow(1 - Math.min(1, w * 1.25), 2);
  return [.9 + .13 * groove, .5 + .5 * groove];
};

// A lock of hair is darker at its root, where the locks above it lie.
const root = dark => t => { const k = Math.min(1, t / .62); return [1, dark + (1 - dark) * k * k * (3 - 2 * k)]; };
const [strandRoot, fleeceRoot] = [root(.66), root(.84)];

// Soft light worked out in Blender: one byte per point for the full and the light model of a sign.
const studioLight = new Map();
// How much of that shade is used. All of it looks dirty on pale wool.
const DEPTH = .82;
export const hasLight = sign => studioLight.has(sign);
export function setLight(sign, buffer) {
  const [full, low] = buffer.byteLength > 8 ? new Uint32Array(buffer, 0, 2) : [0, 0];
  if (!full || buffer.byteLength !== 8 + full + low) return;
  studioLight.set(sign, { full: new Uint8Array(buffer, 8, full), low: new Uint8Array(buffer, 8 + full, low) });
}

function build(sign, low, accent, costume) {
  const { joints, shapes, actors } = pattern(sign, accent, costume);
  const byName = new Map(joints.map((j, i) => [j.id, i]));
  const position = [], normal = [], color = [], finish = [], cloth = [], fur = [], strand = [], skinIndex = [], skinWeight = [];
  const index = [], pile = [];
  const solid = shapes.filter(s => s.radii && !s.paint && !s.bare);
  const drawn = solid.filter(s => !s.ghost);
  const occluders = drawn.filter(s => Math.min(...s.radii) >= 6).map(s => ({ shape: s, r: Math.min(...s.radii) * .93, at: s.at }));
  const groups = new Map();
  for (const s of solid) {
    s.body = ellipsoid(s);
    if (!s.group) continue;
    if (!groups.has(s.group)) groups.set(s.group, []);
    groups.get(s.group).push(s.body);
  }
  const paints = shapes.filter(s => s.paint).map(s => ({ ...s, body: ellipsoid(s), tone: tint(s.color) }));
  const bare = drawn.filter(s => s.surface === 'glass' || s.surface === 'nose').map(s => s.body).concat(shapes.filter(s => s.bare).map(ellipsoid));
  const shaded = new Vector3();
  const baked = studioLight.get(sign)?.[low ? 'low' : 'full'];
  let reached = 0;
  // `held` names the joints that move this point and how strongly. Most points follow one joint only.
  const emit = (s, look, p, n, rgb, uv, dark, held) => {
    let ao = dark;
    // Hats are not part of the Blender light, and use the same estimate as a model without it.
    if (baked && !s.joint.endsWith('Hat')) ao *= 1 - DEPTH * (1 - baked[reached++] / 255);
    else for (const o of occluders) {
      if (o.shape === s || (s.group && o.shape.group === s.group)) continue;
      const x = o.at[0] - p[0], y = o.at[1] - p[1], z = o.at[2] - p[2], d = Math.sqrt(x * x + y * y + z * z);
      if (d > o.r + 14) continue;
      const facing = (x * n[0] + y * n[1] + z * n[2] + o.r) / (d + o.r);
      if (facing > 0) ao *= 1 - .4 * facing * Math.min(1, (o.r + 14 - d) / 14);
    }
    ao = Math.max(.42, ao);
    for (const paint of paints) {
      if (paint.joint !== s.joint || look.kind === 4) continue;
      const k = Math.hypot((p[0] - paint.at[0]) / paint.radii[0], (p[1] - paint.at[1]) / paint.radii[1], (p[2] - paint.at[2]) / paint.radii[2]);
      if (k < 1.6) rgb = rgb.clone().lerp(paint.tone, paint.paint * Math.exp(-2.2 * k * k));
    }
    const scale = s.scale || 1;
    // Fuzz thins out around the eyes and nose, so nothing pokes over them.
    let length = (s.fur ?? look.fur ?? 0) * scale;
    if (length && look.kind !== 3 && look.kind !== 7) for (const o of bare) length *= Math.min(1, Math.max(0, (distance(o, p) + .5) / (length < 1.5 ? 3 : 7)));
    // Shade falls towards the coat's own warm colour instead of grey.
    shaded.set(rgb.r * ao ** .8, rgb.g * ao, rgb.b * ao ** 1.12);
    position.push(...p); normal.push(...n); color.push(shaded.x, shaded.y, shaded.z);
    finish.push(look.rough, look.kind || 0, s.eye ?? (look.metal ? 9 : s.hem || look.fleece ? 1 : 0));
    cloth.push(...uv);
    fur.push(length, look.curl || 0, (look.grain || 1) / scale, look.clump || 0);
    strand.push(look.comb || 0);
    const pull = held ? [...held].sort((a, b) => b[1] - a[1]).slice(0, 4).filter(([, w]) => w > .02) : [[s.joint, 1]];
    const whole = pull.reduce((sum, [, w]) => sum + w, 0);
    for (let k = 0; k < 4; k++) { skinIndex.push(pull[k] ? byName.get(pull[k][0]) : 0); skinWeight.push(pull[k] ? pull[k][1] / whole : 0); }
  };
  const n = [0, 0, 0], own = [];
  for (const s of shapes) {
    if (s.paint || s.bare || s.ghost) continue;
    const look = surfaces[s.surface], first = position.length / 3, base = tint(s.color);
    let faces;
    if (s.radii) {
      const r = Math.max(...s.radii);
      // Fur hides the outline underneath it, so furry shapes need fewer facets than bare ones.
      const want = s.surface === 'glass' ? 26 : Math.round((r > 45 ? 46 : r > 28 ? 36 : r > 18 ? 32 : r > 14 ? 24 : r > 5 ? 16 : 10) * (look.fur > 2 ? .88 : 1));
      const ball = sphere(low ? Math.max(8, Math.round(want * .6)) : want), family = s.group && groups.get(s.group);
      const count = ball.position.length / 3, buried = new Uint8Array(count);
      for (let i = 0; i < count; i++) {
        const ux = ball.position[i * 3], uy = ball.position[i * 3 + 1], uz = ball.position[i * 3 + 2];
        // A cup is a ball whose upper half is pressed flat.
        const p = outward(s.body, ux, uy > 0 ? uy * (s.cup ?? 1) : uy, uz);
        let rgb = base, held;
        for (const o of drawn) if (o !== s && (o.joint === s.joint || (s.group && o.group === s.group)) && distance(o.body, p) < (o.group === s.group && s.group ? -1.6 : -3.5 - (s.fur ?? look.fur ?? 0))) { buried[i] = 1; break; }
        if (family) {
          own.length = family.length;
          for (let pass = 0; pass < 3; pass++) { const d = blend(family, p, s.soft || 3.2, n, own); for (let k = 0; k < 3; k++) p[k] -= n[k] * d; }
          blend(family, p, s.soft || 3.2, n, own);
          rgb = new Color(0);
          held = new Map();
          family.forEach((o, k) => {
            const c = tint(o.shape.color); rgb.r += c.r * own[k]; rgb.g += c.g * own[k]; rgb.b += c.b * own[k];
            held.set(o.shape.joint, (held.get(o.shape.joint) || 0) + own[k]);
          });
        } else distance(s.body, p, n);
        emit(s, look, p, n, rgb, look.kind === 3 || look.kind === 7 ? [Math.asin(uy) * s.radii[1], Math.atan2(ux, uz) / 6.2832, r] : [ux, uy, uz], 1, held);
      }
      faces = [];
      for (let i = 0; i < ball.index.length; i += 3) {
        const [a, b, c] = [ball.index[i], ball.index[i + 1], ball.index[i + 2]];
        if (!(buried[a] && buried[b] && buried[c])) faces.push(a, b, c);
      }
    } else {
      const horn = look.kind === 1, thick = Math.max(...s.points.map(p => p[3]));
      const rows = Math.round((s.points.length - 1) * (s.rows || 5) * (low ? .5 : 1));
      const tube = sweep(s.points, { rows, sides: s.sides ? Math.max(6, Math.round(s.sides * (low ? .7 : 1))) : low ? 8 : thick > 7 ? 16 : thick > 3 ? 11 : 7, flat: s.flat, face: s.face, cap: s.cap, ridge: horn && s.rings ? ridge(s.rings) : look.fleece ? fleeceRoot : look.kind === 7 ? strandRoot : null });
      for (let i = 0; i < tube.position.length / 3; i++) {
        const at = i * 3;
        emit(s, look, tube.position.slice(at, at + 3), tube.normal.slice(at, at + 3), base, [tube.uv[i * 2], tube.uv[i * 2 + 1], thick], tube.shade[i]);
      }
      faces = tube.index;
    }
    for (const i of faces) index.push(first + i);
    if ((s.fur ?? look.fur ?? 0) > 0) for (const i of faces) pile.push(first + i);
  }
  // A light made for an older shape would shade the wrong points. Start again without it.
  if (baked && reached !== baked.length) { studioLight.delete(sign); return build(sign, low, accent, costume); }
  const attributes = {};
  const set = (name, values, size, Type = Float32Array) => { attributes[name] = [new Type(values), size]; };
  set('position', position, 3); set('normal', normal, 3); set('color', color, 3);
  set('finish', finish, 3); set('cloth', cloth, 3); set('fur', fur, 4); set('comb', strand, 1);
  set('skinIndex', skinIndex, 4, Uint16Array); set('skinWeight', skinWeight, 4);
  return { joints, actors, byName, attributes, index: new Uint32Array(index), pile: new Uint32Array(pile) };
}

// Building takes tens of milliseconds, and a stage is rebuilt whenever a sheet closes, so keep the last few on hand.
const ready = new Map();
function skinFor(sign, low, accent, costume) {
  const key = [sign, !!low, accent, costume, hasLight(sign)].join('|');
  const model = ready.get(key) || build(sign, low, accent, costume);
  ready.delete(key); ready.set(key, model);
  if (ready.size > 3) ready.delete(ready.keys().next().value);
  return model;
}

export function makeSkin(sign, { low = false, accent, costume } = {}) {
  const { joints, actors, byName, attributes, index, pile } = skinFor(sign, low, accent, costume);
  const point = new Vector3();
  const bones = joints.map(j => {
    const bone = new Bone();
    bone.name = j.id;
    bone.position.fromArray(j.at);
    if (j.parent) bone.position.sub(point.fromArray(joints[byName.get(j.parent)].at));
    return bone;
  });
  joints.forEach((j, i) => { if (j.parent) bones[byName.get(j.parent)].add(bones[i]); });
  const geometry = new BufferGeometry();
  for (const [name, [values, size]] of Object.entries(attributes)) geometry.setAttribute(name, new BufferAttribute(values, size));
  geometry.setIndex(new BufferAttribute(index, 1));
  // How far each eyelid is lowered and how it slants, for two eyes on up to two characters.
  const lids = Array.from({ length: 4 }, () => new Vector2());
  const mesh = new SkinnedMesh(geometry, skinMaterial(lids));
  mesh.name = 'MOVO_' + sign;
  mesh.add(bones[0]);
  mesh.frustumCulled = false;
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.bind(new Skeleton(bones));
  // Every hair layer is one instance of the same skin, drawn from the root outwards.
  const shells = new InstancedBufferGeometry();
  for (const name of Object.keys(attributes)) shells.setAttribute(name, geometry.attributes[name]);
  shells.setIndex(new BufferAttribute(pile, 1));
  shells.setAttribute('layer', new InstancedBufferAttribute(Float32Array.from({ length: MAX_LAYERS }, (_, i) => i + 1), 1));
  const coat = new SkinnedMesh(shells, furMaterial());
  coat.name = 'MOVO_' + sign + '_fur';
  coat.frustumCulled = false;
  coat.receiveShadow = true;
  coat.renderOrder = 2;
  coat.bind(mesh.skeleton, new Matrix4());
  const layers = count => {
    const n = Math.max(4, Math.min(MAX_LAYERS, Math.round(count)));
    shells.instanceCount = n;
    coat.material.userData.layers.value = n;
    return n;
  };
  layers(low ? 8 : 14);
  return { mesh, coat, actors, lids, layers, bones: Object.fromEntries(bones.map(b => [b.name, b])),
    dispose() { mesh.skeleton.dispose(); geometry.dispose(); shells.dispose(); mesh.material.dispose(); coat.material.dispose(); } };
}
