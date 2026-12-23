import { cos, list, sideName, sides, sin, tau } from './kit.js';
import { bandana, face, paw, sun } from './parts.js';

const gold = 'dcc08c';

export function leo(k, c) {
  const base = k.bind('Base', 'Root', [0, 0, 0]), body = k.bind('Chest', base, [0, 26, -10]), head = k.bind('Head', body, [0, 78, 6]);
  k.trunk(body, c.coat, [0, 54, 0], [31, 26, 26]);
  k.trunk(body, c.coat, [0, 34, -8], [39, 30, 33]);
  k.ball(body, c.light, [0, 38, 6], [25, 28, 24.5], 0, 'coat');
  for (const s of sides) {
    const side = sideName(s), hind = k.bind('Foot' + side, base, [s * 26, 26, -2]);
    k.socket(hind, c.coat, [s * 33, 23, -2], [17, 21, 22]);
    k.soft(hind, c.coat, [s * 42, 12, 5], [12, 10, 17], { blend: 3 });
    paw(k, hind, [s * 47, 9.4, 17], { tone: c.light, crease: c.crease, r: 13, yaw: s * .42 });
    const front = k.bind('Arm' + side, body, [s * 15, 52, 15]);
    k.socket(front, c.coat, [s * 15.5, 48, 15], [13, 14, 13.5]);
    k.soft(front, c.coat, [s * 15.5, 29, 23], [12, 22, 12.6], { blend: 3 });
    paw(k, k.bind('Hand' + side, front, [s * 15, 14, 26]), [s * 16, 9.8, 33], { tone: c.light, crease: c.crease, r: 14.6, yaw: s * .06 });
  }
  const h = k.shift([0, -7, 0]);
  const f = face(h, head, {
    skull: [[0, 125, 18, 41, 35, 35], [0, 112, 23, 39, 26, 33]], tone: c.coat, surface: 'coat', eye: [21.5, 119, 6], brow: 'c9a26c',
    nose: { tone: 'd98f7c', y: 108.5 }, smile: 100.5, snout: { at: [0, 103, 41.5], radii: [22, 14.5, 16], tone: c.light }, blush: 'eba183', glow: .45, wide: 9.4,
  });
  // The pale muzzle runs softly into the cheeks and up between the eyes.
  for (const [x, y, rx, ry, strength] of [[0, 95, 36, 16, 1], [-21, 101, 16, 13, .8], [21, 101, 16, 13, .8], [0, 117, 9, 17, .8]]) h.paint(head, c.light, [x, y, f.on(Math.abs(x), y)], [rx, ry, 22], strength);
  h.soft(head, c.mane, [0, 124, -10], [53, 47, 31], { surface: 'mane', blend: 2 });
  // Three rows of thick, swept locks frame the face. The lower ones fall over the chest.
  const row = (n, inner, outer, z, wide, shift, tones, skip = () => false) => list(n, i => {
    const a = i * tau / n + shift, way = cos(a) < 0 ? 1 : -1;
    if (skip(a)) return;
    const out = outer + 3 * sin(i * 2.7), at = (r, turn, dz) => [r * cos(a + way * turn), 124 + r * .92 * sin(a + way * turn), z + dz];
    h.lock(head, tones[i % tones.length], [[...at(inner, -.05, -2), wide * .7], [...at(inner + (out - inner) * .36, 0, 5), wide], [...at(inner + (out - inner) * .72, .14, 5), wide * .86], [...at(out, .32, 1), wide * .4], [...at(out + 1, .42, -1), wide * .12]]);
  });
  row(15, 48, 82, -20, 13.4, .1, [c.deep, c.mane]);
  row(17, 44, 74, -2, 13, .28, [c.mane, c.deep, c.mane]);
  row(15, 39, 61, 16, 11.4, .12, [c.tip, c.mane, c.mane], a => Math.abs(sin(a) - .72) < .16);
  // The forelock: soft locks swept off the crown.
  for (const [x, tx, ty, w, tone] of [[-6, -29, 148, 10, c.mane], [8, 30, 149, 10, c.mane], [-2, -14, 143, 10.4, c.tip], [5, 14, 143, 10, c.tip], [2, 1, 146, 9.4, c.mane]]) {
    const depth = f.on(Math.abs(tx), ty);
    h.lock(head, tone, [[x, 164, 20, w * .7], [x + (tx - x) * .35, 162, 32, w], [x + (tx - x) * .8, (162 + ty) / 2 + 2, depth + 3, w * .84], [tx, ty, depth + 3, w * .42], [tx * 1.1, ty - 3, depth + 2, w * .12]]);
  }
  for (const s of sides) {
    const ear = h.bind('Ear' + sideName(s), head, [s * 33, 148, 30]);
    h.ball(ear, c.coat, [s * 37, 152, 33], [12.4, 12.8, 6.4], -s * .5, 'coat', { yaw: s * .25 });
    h.ball(ear, 'e9c3a6', [s * 37.4, 151, 37.2], [7.8, 8.2, 3.8], -s * .5, 'velour', { yaw: s * .25 });
  }
  const tail = k.bind('Tail', body, [-14, 20, -34]);
  k.line(tail, c.coat, [[-10, 18, -32, 6], [-38, 11, -40, 5.4], [-64, 20, -38, 5], [-71, 44, -34, 4.6]], 'coat', { rows: 4, sides: 10 });
  for (const [dx, ty, w, tone] of [[-6, 84, 8, c.deep], [7, 83, 8, c.mane], [0, 90, 9.6, c.tip]]) k.lock(tail, tone, [[-71, 44, -34, 4], [-72 + dx, 56, -32, w], [-71 + dx * 1.3, 69, -31, w * .9], [-67 + dx * .8, ty - 5, -30, w * .4], [-65 + dx * .5, ty, -30, .9]]);
  bandana(k, body, c.trim, { at: [0, 71, 9], r: [28, 29], drop: 9 }, { half: 29, long: 31, emblem: sun(gold) });
}
