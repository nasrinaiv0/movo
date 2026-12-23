import { blend, ellipsoid } from './form.js';

export const { sin, cos, PI } = Math;
export const tau = 2 * PI;
export const sideName = s => s < 0 ? 'Left' : 'Right';
export const sides = [-1, 1];
export const list = (n, make) => Array.from({ length: n }, (_, i) => make(i));

// How softly the body, shoulders and hips melt together, in millimetres.
const TRUNK = 3;

/*
 * The drawing tools of one character. Shapes are written in that character's own millimetres, facing +Z, and scaled and
 * placed here. Shapes that share a group melt into one soft surface. Everything else keeps a visible seam.
 */
export function kit({ add, shapes }, { prefix = '', size = 1, origin = [0, 0, 0], pelt = 'coat' }) {
  const pos = a => a.map((n, k) => n * size + origin[k]);
  const bind = (id, parent, at) => add(prefix + id, parent, pos(at));
  const ball = (joint, color, at, radii, roll = 0, surface = 'velour', more) =>
    shapes.push({ joint, color, at: pos(at), radii: radii.map(n => n * size), roll, surface, tilt: 0, yaw: 0, scale: size, ...more });
  // A path of [x, y, z, thickness]. It tapers and curves, for horns, tails, ribbons and locks of hair.
  const line = (joint, color, points, surface = 'ink', more) =>
    shapes.push({ joint, color, points: points.map(p => [...pos(p.slice(0, 3)), (p[3] ?? 1) * size]), surface, scale: size, ...more });
  const soft = (joint, color, at, radii, { surface = pelt, group = joint, blend: melt = 5, ...more } = {}) =>
    ball(joint, color, at, radii, more.roll || 0, surface, { ...more, group: prefix + group + '-' + surface, soft: melt * size });
  const trunk = (joint, color, at, radii, more) => soft(joint, color, at, radii, { group: 'trunk', blend: TRUNK, ...more });
  // Shoulders and hips melt into the body and bend with it. The limb starts from a hidden copy of the same ball, so it
  // flows out of the joint without ever sticking to the body when it is raised.
  const socket = (joint, color, at, radii, more = {}) => {
    trunk(joint, color, at, radii, more);
    soft(joint, color, at, radii, more);
    shapes[shapes.length - 1].ghost = true;
  };
  const curl = (joint, color, [x, y, z], r, more) =>
    soft(joint, color, [x, y, z], [r, r * .94, r * .96], { surface: 'wool', blend: 1.3, ...more });
  // A tuft of wool: a fat drop that leaves the surface at `at`, hangs along `fall` and curls sideways at its tip.
  const tuft = (joint, color, at, out, r, { fall = [0, -1, 0], swirl = .5, surface = 'wool', long = 1 } = {}) => {
    const n = Math.hypot(...out) || 1, o = out.map(v => v / n), dot = fall[0] * o[0] + fall[1] * o[1] + fall[2] * o[2];
    const g = Math.hypot(...fall.map((v, i) => v - o[i] * dot)) || 1, down = fall.map((v, i) => (v - o[i] * dot) / g);
    const side = [o[1] * down[2] - o[2] * down[1], o[2] * down[0] - o[0] * down[2], o[0] * down[1] - o[1] * down[0]];
    const step = (d, l, w, t) => [...at.map((v, i) => v + r * (down[i] * d * long + o[i] * l + side[i] * w * swirl)), t * r];
    line(joint, color, [step(-.9, -.4, 0, .66), step(-.3, .16, -.12, 1), step(.4, .22, .16, .98), step(.98, .08, .62, .62), step(1.2, -.04, 1.12, .26)], surface, { sides: 9, rows: 2, cap: .8 });
  };
  // A thick strand of hair: rounded at the root, bent once and drawn to a tip.
  const lock = (joint, color, points, more) => line(joint, color, points, 'mane', { sides: 9, rows: 3, cap: .5, ...more });
  // Colour that changes softly within one surface: blush, creases and markings.
  const paint = (joint, color, at, radii, strength) =>
    shapes.push({ joint, color, at: pos(at), radii: radii.map(n => n * size), paint: strength });
  // A place where no hair may grow, such as an open mouth.
  const bare = (joint, at, radii) => shapes.push({ joint, at: pos(at), radii: radii.map(n => n * size), bare: true });
  // Depth of a rounded surface at a point of the face, so a feature sits on it whatever its shape.
  const relief = (balls, melt) => {
    const form = balls.map(([x, y, z, ...radii]) => ellipsoid({ at: [x, y, z], radii }));
    return (x, y, lift = 0) => {
      const p = [x, y, 96];
      for (let i = 0; i < 40; i++) p[2] -= .8 * blend(form, p, melt, [], []);
      return p[2] + lift;
    };
  };
  // The same tools with every point moved, so a whole head can be placed at once.
  const shift = by => kit({ add, shapes }, { prefix, size, origin: pos(by), pelt });
  return { prefix, size, shift, bind, ball, line, soft, trunk, socket, curl, tuft, lock, paint, bare, relief };
}
