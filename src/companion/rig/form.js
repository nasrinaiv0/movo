import { Euler, Matrix4, Quaternion, SphereGeometry, Vector3 } from 'three';

// Shape maths for the companions, free of materials. Everything is in rest space.
const spheres = new Map();
export function sphere(seg) {
  if (!spheres.has(seg)) {
    const geo = new SphereGeometry(1, seg, Math.max(6, Math.round(seg * .7)));
    spheres.set(seg, { position: geo.attributes.position.array, uv: geo.attributes.uv.array, index: Array.from(geo.index.array) });
    geo.dispose();
  }
  return spheres.get(seg);
}

export function ellipsoid(shape) {
  const matrix = new Matrix4().makeRotationFromQuaternion(new Quaternion().setFromEuler(new Euler(shape.tilt || 0, shape.yaw || 0, shape.roll || 0)));
  const e = matrix.elements;
  return { shape, at: shape.at, r: shape.radii, x: [e[0], e[1], e[2]], y: [e[4], e[5], e[6]], z: [e[8], e[9], e[10]], reach: Math.max(...shape.radii) };
}
export const outward = (o, x, y, z) => [
  o.at[0] + o.x[0] * x * o.r[0] + o.y[0] * y * o.r[1] + o.z[0] * z * o.r[2],
  o.at[1] + o.x[1] * x * o.r[0] + o.y[1] * y * o.r[1] + o.z[1] * z * o.r[2],
  o.at[2] + o.x[2] * x * o.r[0] + o.y[2] * y * o.r[1] + o.z[2] * z * o.r[2]];

// Signed distance to an ellipsoid (first-order) with its outward direction written to `out`.
export function distance(o, p, out) {
  const dx = p[0] - o.at[0], dy = p[1] - o.at[1], dz = p[2] - o.at[2];
  const lx = dx * o.x[0] + dy * o.x[1] + dz * o.x[2], ly = dx * o.y[0] + dy * o.y[1] + dz * o.y[2], lz = dx * o.z[0] + dy * o.z[1] + dz * o.z[2];
  const k = Math.hypot(lx / o.r[0], ly / o.r[1], lz / o.r[2]);
  const gx = lx / o.r[0] ** 2, gy = ly / o.r[1] ** 2, gz = lz / o.r[2] ** 2;
  const g = Math.hypot(gx, gy, gz) || 1e-6;
  if (out) for (let i = 0; i < 3; i++) out[i] = (o.x[i] * gx + o.y[i] * gy + o.z[i] * gz) / g;
  return k < 1e-4 ? -Math.min(...o.r) : k * (k - 1) / g;
}

// Several overlapping balls read as one soft body: a smooth union moves each vertex to the shared surface and gives it
// the shared normal. `weight` receives how much each ball owns that point, which also blends their colours.
const each = [0, 0, 0];
export function blend(balls, p, softness, normal, weight) {
  let total = 0;
  normal[0] = normal[1] = normal[2] = 0;
  for (let i = 0; i < balls.length; i++) {
    const d = distance(balls[i], p, each);
    const w = Math.exp(-Math.max(-30, Math.min(30, d / softness)));
    weight[i] = w; total += w;
    for (let k = 0; k < 3; k++) normal[k] += each[k] * w;
  }
  for (let i = 0; i < balls.length; i++) weight[i] /= total;
  const n = Math.hypot(...normal) || 1;
  for (let k = 0; k < 3; k++) normal[k] /= n;
  return -softness * Math.log(total);
}

const spline = (a, b, c, d, t) => .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3);
// Sweep a round or flat profile along a path without twisting, and close both ends.
export function sweep(points, { rows, sides, flat = 1, face, ridge, cap = 1 }) {
  const n = points.length - 1, position = [], normal = [], uv = [], shade = [], index = [];
  const at = t => {
    const f = Math.min(n - 1e-6, Math.max(0, t * n)), i = Math.floor(f), q = f - i;
    return [0, 1, 2, 3].map(k => spline(points[Math.max(0, i - 1)][k], points[i][k], points[i + 1][k], points[Math.min(n, i + 2)][k], q));
  };
  const tangent = new Vector3(), side = new Vector3(), up = new Vector3(), v = new Vector3();
  let along = 0, previous;
  const rings = [];
  for (let i = 0; i <= rows; i++) {
    const t = i / rows, c = at(t), a = at(Math.max(0, t - .5 / rows)), b = at(Math.min(1, t + .5 / rows));
    tangent.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
    if (!i) up.fromArray(face || (Math.abs(tangent.y) > .8 ? [0, 0, 1] : [0, 1, 0]));
    if (face) up.fromArray(face);
    up.addScaledVector(tangent, -up.dot(tangent)).normalize();
    side.crossVectors(tangent, up).normalize();
    if (previous) along += Math.hypot(c[0] - previous[0], c[1] - previous[1], c[2] - previous[2]);
    previous = c;
    rings.push({ c, up: up.clone(), side: side.clone(), tangent: tangent.clone(), along, t, r: Math.max(.05, c[3]) });
  }
  // Rounded ends: two extra small rings and a pole at each end.
  const ends = [];
  for (const [ring, sign] of [[rings[0], -1], [rings[rows], 1]]) {
    const list = [];
    for (const q of [.35, .72, .93, 1]) {
      const push = Math.min(ring.r * flat, ring.r) * cap * q * sign;
      list.push({ ...ring, r: ring.r * Math.sqrt(Math.max(0, 1 - q * q)), cap: q * sign, c: ring.c.map((x, k) => k < 3 ? x + ring.tangent.getComponent(k) * push : x) });
    }
    ends.push(sign < 0 ? list.reverse() : list);
  }
  const all = [...ends[0], ...rings, ...ends[1]];
  all.forEach(ring => {
    const bump = ridge ? ridge(ring.t) : [1, 1];
    for (let j = 0; j <= sides; j++) {
      const a = j / sides * Math.PI * 2, cos = Math.cos(a), sin = Math.sin(a), r = ring.r * bump[0];
      for (let k = 0; k < 3; k++) position.push(ring.c[k] + (ring.side.getComponent(k) * cos + ring.up.getComponent(k) * sin * flat) * r);
      v.copy(ring.side).multiplyScalar(cos * flat).addScaledVector(ring.up, sin);
      if (ring.cap) v.normalize().multiplyScalar(Math.sqrt(1 - ring.cap ** 2)).addScaledVector(ring.tangent, ring.cap);
      v.normalize();
      normal.push(v.x, v.y, v.z);
      uv.push(ring.along, j / sides);
      shade.push(bump[1]);
    }
  });
  for (let i = 0; i < all.length - 1; i++) for (let j = 0; j < sides; j++) {
    const a = i * (sides + 1) + j, b = a + sides + 1;
    index.push(a, b, a + 1, b, b + 1, a + 1);
  }
  return { position, normal, uv, shade, index, length: along };
}
