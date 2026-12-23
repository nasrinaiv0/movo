import { cos, list, PI, sideName, sides, sin, tau } from './kit.js';

const ink = '33211f';

// A foot seen from the front: a rounded paw with separate toes and a dark crease between each two.
export function paw(k, joint, [x, y, z], { tone, crease, r = 12, toes = 4, yaw = 0 }) {
  const group = joint + '-paw', turn = (dx, dy, dz) => [x + dx * cos(yaw) + dz * sin(yaw), y + dy, z - dx * sin(yaw) + dz * cos(yaw)];
  k.ball(joint, tone, turn(0, r * .06, -r * .1), [r, r * .74, r * 1.02], 0, 'paw', { yaw, group, soft: .8 * k.size });
  const span = r * .74, at = i => (i - (toes - 1) / 2) / ((toes - 1) / 2);
  for (let i = 0; i < toes; i++) {
    const t = at(i);
    k.ball(joint, tone, turn(t * span, -r * .1, r * (.74 - .24 * t * t)), [r * .31, r * .5, r * .5], 0, 'paw', { yaw: yaw + t * .22, group, soft: .8 * k.size });
    if (i) {
      const m = (at(i - 1) + t) / 2;
      k.paint(joint, crease, turn(m * span, -r * .02, r * (1.1 - .24 * m * m)), [r * .1, r * .5, r * .42], .8);
    }
  }
}

// A cloven hoof: two hard toes with a real gap.
export function hoof(k, joint, [x, y, z], { tone, r = 12 }) {
  for (const j of sides) {
    k.ball(joint, tone, [x + j * r * .47, y, z], [r * .54, r * .62, r * .92], 0, 'suede', { yaw: j * .12, group: joint + '-hoof', soft: .5 * k.size });
  }
  k.paint(joint, ink, [x, y, z + r * .86], [r * .1, r * .6, r * .5], .55);
}

// A small hand with four fingers and a thumb, resting on something in front of it.
export function hand(k, joint, side, [x, y, z], { tone, crease, r = 9 }) {
  const group = joint + '-hand';
  k.ball(joint, tone, [x, y, z], [r, r * .92, r * .9], 0, 'paw', { group, soft: .8 * k.size });
  for (let i = 0; i < 4; i++) {
    const t = (i - 1.5) / 1.5;
    k.ball(joint, tone, [x + t * r * .72, y - r * (.62 - .14 * t * t), z + r * .52], [r * .29, r * .5, r * .38], t * .18, 'paw', { group, soft: .7 * k.size });
    if (i) k.paint(joint, crease, [x + (t - 1 / 3) * r * .72, y - r * .7, z + r * .86], [r * .1, r * .42, r * .36], .75);
  }
  k.ball(joint, tone, [x - side * r * .86, y + r * .06, z + r * .42], [r * .3, r * .46, r * .36], side * .7, 'paw', { group, soft: .7 * k.size });
}

// A foot held up to the viewer: toes along the top, one large pad and four small ones.
export function sole(k, joint, side, [x, y, z], { tone, pad, r = 13 }) {
  const group = joint + '-paw', lean = -side * .16;
  const turn = (dx, dy, dz) => [x + dx * cos(lean) - dy * sin(lean), y + dx * sin(lean) + dy * cos(lean), z + dz];
  k.ball(joint, tone, [x, y, z], [r * .96, r * 1.06, r * .7], lean, 'paw', { group, soft: 1 * k.size });
  k.ball(joint, pad, turn(0, -r * .26, r * .56), [r * .56, r * .5, r * .2], lean, 'suede');
  for (let i = 0; i < 4; i++) {
    const t = (i - 1.5) / 1.5, dx = t * r * .68, dy = r * (.82 - .3 * t * t);
    k.ball(joint, tone, turn(dx, dy, r * .16), [r * .3, r * .38, r * .44], lean - t * .3, 'paw', { group, soft: .8 * k.size });
    k.ball(joint, pad, turn(dx * .94, dy - r * .08, r * .54), [r * .16, r * .2, r * .13], lean - t * .3, 'suede');
  }
}

/*
 * A plush face: small dark eyes set wide apart, a tiny nose and a closed smile. `skull` is a list of [x, y, z, rx, ry, rz].
 * `snout` is one more such ball in front of it. Returns the depth of the face, for anything placed on it later.
 */
export function face(k, head, { skull, melt = 6, tone, surface = 'velour', group = head, snout, eye: [ex, ey, er = 5.8], blush = 'f0a99a', glow = .55, brow, nose, smile, wide = 8.4, nostrils }) {
  for (const [x, y, z, ...radii] of skull) k.soft(head, tone, [x, y, z], radii, { surface, group, blend: melt });
  const on = k.relief(skull, melt);
  if (snout) k.ball(head, snout.tone || tone, snout.at, snout.radii, 0, 'velour', { group: head + '-snout', soft: k.size });
  const front = (x, y, lift = 0) => {
    if (!snout) return on(x, y, lift);
    const [cx, cy, cz] = snout.at, [rx, ry, rz] = snout.radii;
    const inside = 1 - ((x - cx) / rx) ** 2 - ((y - cy) / ry) ** 2;
    return Math.max(on(x, y), inside > 0 ? cz + rz * Math.sqrt(inside) : -99) + lift;
  };
  for (const s of sides) {
    const side = sideName(s), depth = on(ex, ey);
    k.paint(head, blush, [s * (ex + 9), ey - 11, on(ex + 9, ey - 11)], [9.5, 7, 13], glow);
    const eye = k.bind('Eye' + side, head, [s * ex, ey, depth - 3]);
    // The eye's own colour is its lid. The bead, its warm rim and the lash are drawn by the material.
    k.ball(eye, tone, [s * ex, ey, depth - er * .22], [er, er * 1.06, er * .74], 0, 'glass', { yaw: s * .3, eye: (k.prefix ? 2 : 0) + (s < 0 ? 1 : 2) });
    const lid = k.bind('Lid' + side, head, [s * ex, ey, depth]);
    const arc = er * 1.06;
    k.line(lid, ink, [[-1, .34, .42], [-.6, -.18, .8], [0, -.4, .95], [.6, -.18, .8], [1, .34, .42]].map(([x, y, w]) => [s * ex + x * arc, ey + y * arc, on(ex + x * arc * s, ey + y * arc, 1.5), w]));
    const above = ey + er + 5.4, lift = k.bind('Brow' + side, head, [s * (ex + .6), above, on(ex, above)]);
    k.line(lift, brow, [[-4.4, -.8, .7], [0, .6, 1.35], [4.4, -.6, .7]].map(([x, y, w]) => [s * (ex + .6) + x, above + y, on(Math.abs(s * (ex + .6) + x), above + y, .3), w]), 'velour');
  }
  if (nose) k.ball(head, nose.tone, [0, nose.y, front(0, nose.y, nose.lift ?? .3)], nose.radii || [5.2, 3.2, 3], 0, 'nose');
  if (nostrils) for (const s of sides) k.ball(head, nostrils.tone, [s * nostrils.x, nostrils.y, front(nostrils.x, nostrils.y, -.5)], [2, 2.9, 1.7], -s * .4, 'suede');
  // The smile. The open mouth hangs from the same line.
  const mouth = k.bind('Mouth', head, [0, smile, front(0, smile)]);
  if (nose) k.line(head, ink, [[0, nose.y - 2.4, front(0, nose.y - 2.4, .1), .42], [0, smile + .9, front(0, smile + .9, .1), .42]]);
  k.bare(head, [0, smile - 1, front(0, smile) - 2], [wide + 2.4, 5.6, 5]);
  const u = wide / 6.4;
  k.line(mouth, ink, [[-6.4, 1, .3], [-4.8, -.9, .5], [-2.4, -1.2, .55], [0, .7, .55], [2.4, -1.2, .55], [4.8, -.9, .5], [6.4, 1, .3]]
    .map(([x, y, w]) => [x * u, smile + y, front(x * u, smile + y, .22), w]));
  const open = k.bind('Voice', head, [0, smile, front(0, smile) - 1]);
  k.ball(open, '6b1f2a', [0, smile + .2, front(0, smile - 2.4) - .7], [4.2 * u, 6.8, 2.2], 0, 'satin', { cup: .1 });
  k.ball(open, 'ee8a86', [0, smile - 3.6, front(0, smile - 2.4) + .4], [2.6 * u, 2.3, 1.7], 0, 'satin');
  return { on, front };
}

// A soft neck band. `at` is its centre, `r` its half width and depth, `drop` how far the front hangs.
function band(k, joint, tone, { at: [x, y, z], r: [rx, rz], drop = 8, thick = 3.4 }) {
  k.line(joint, tone, list(19, i => {
    const a = .4 + i / 18 * tau;
    return [x + rx * sin(a), y - drop * (.5 + .5 * cos(a)) + sin(i * 1.7) * .3, z + rz * cos(a), thick];
  }), 'cloth', { rows: 3, flat: .62, sides: 9 });
  return [x, y - drop, z + rz];
}

// A leafy bow with a woollen ball.
export function bow(k, joint, tone, neck, { ball: pearl = 'f6ead8', turn = 0 } = {}) {
  const [cx, y, z] = band(k, joint, tone, neck), x = cx + turn, tail = k.bind('Scarf', joint, [x, y, z]);
  for (const [dx, dy, ex, ey, w] of [[-3, 1.4, -19, 7, 6], [3, 1.4, 19, 7, 6], [-2.4, -1, -14, -12, 5.4], [2.4, -1, 15, -11, 5.4]]) {
    k.line(tail, tone, [[x + dx, y + dy, z + 2, 2], [x + (dx + ex) / 2, y + (dy + ey) / 2 + 1, z + 4.4, w], [x + ex, y + ey, z + 1.6, .7]], 'cloth', { flat: .34, face: [0, .1, 1], rows: 6, sides: 10 });
  }
  k.ball(tail, tone, [x, y, z + 3], [5.4, 4.8, 4.6], 0, 'velour');
  if (pearl) k.ball(tail, pearl, [x + 1, y - 12, z + 5.4], [8.4, 8, 7.6], 0, 'wool');
}

// A folded neckerchief with a stitched hem. `emblem` may draw on its front.
export function bandana(k, joint, tone, neck, { half = 25, long = 30, bend = 5, emblem } = {}) {
  const [x, y, z] = band(k, joint, tone, neck), tail = k.bind('Scarf', joint, [x, y + 2, z - 2]);
  k.line(tail, tone, [[x, y + 4, z - 3, half * .97], [x, y - long * .32, z + bend * .4, half * .7], [x, y - long * .68, z + bend * .75, half * .36], [x, y - long, z + bend * .8, 1]],
    'cloth', { flat: .2, face: [0, .16, 1], rows: 8, sides: 20, cap: .1, hem: true });
  emblem?.((color, dx, dy, radii, roll = 0) => k.ball(tail, color, [x + dx, y - long * .34 + dy, z + bend * .45 + half * .145 * Math.sqrt(Math.max(.05, 1 - (dx / (half * .7)) ** 2))], radii, roll, 'velour'));
}

export const sun = gold => put => {
  put(gold, 0, 0, [4.1, 4.1, 1.7]);
  for (let i = 0; i < 8; i++) put(gold, 7.2 * cos(i * PI / 4), 7.2 * sin(i * PI / 4), [i % 2 ? 1.7 : 2.5, .85, 1], i * PI / 4);
};
export const sprig = gold => put => {
  put(gold, 0, -2, [.75, 7.4, .9]);
  put(gold, 0, 7.6, [1.7, 3.5, 1.2]);
  for (const s of sides) for (const [y, l] of [[3.4, 3.6], [-1, 3.9], [-5.2, 3.2]]) put(gold, s * 3.9, y + 1.4, [l, 1.55, 1.1], s * .75);
};

// A drop-shaped sprig for the arrow of the archer.
export const arrow = gold => put => {
  put(gold, 0, 0, [9, .8, .9], .8);
  for (const [x, y, roll] of [[5.6, 7.4, 1.5], [7.8, 4.6, .1]]) put(gold, x - 1, y - 1, [3.4, .95, 1], roll);
  for (const [x, y] of [[-6.4, -4.6], [-4.6, -6.4]]) put(gold, x, y, [2.4, .9, 1], x < y ? 1.7 : -.1);
  for (const s of sides) for (const i of [0, 1, 2]) put(gold, s * (8.6 - i * 1.4) - 1.5 * s * i, -s * (2 + i * 3.4) - 1, [2.2, 1, .9], .8 + s * .5);
};

// A ribbed scallop shell on a twisted cord.
export function pendant(k, joint, cord, pearl, neck) {
  const [x, y, z] = band(k, joint, cord, { thick: 2.6, ...neck }), tail = k.bind('Scarf', joint, [x, y, z]);
  k.ball(tail, cord, [x, y - 1, z + 2], [3.6, 4, 3.2], 0, 'velour');
  for (let i = -3; i <= 3; i++) {
    const a = i * .3;
    k.ball(tail, pearl, [x + sin(a) * 9, y - 5 - cos(a) * 9, z + 3.4 - Math.abs(i) * .5], [2.5, 8.4 - Math.abs(i) * .5, 3], a, 'suede', { group: tail + '-shell', soft: .4 * k.size });
  }
}

// Three thin whiskers on each cheek.
export function whiskers(k, head, f, tone, [x, y], long = 24) {
  for (const s of sides) for (const i of [-1, 0, 1]) {
    k.line(head, tone, [[s * x, y + i * 3, f.on(x, y + i * 3, .4), .5], [s * (x + long * .55), y + i * 5.4 - 1, f.on(x, y) + 5, .42], [s * (x + long), y + i * 7.4 - 3.6, f.on(x, y) + 3, .2]], 'horn', { rows: 3, sides: 6 });
  }
}

// A pointed ear with a soft lining.
export function pointedEar(k, head, s, { root: [x, y, z], tip: [tx, ty, tz], wide, tone, lining }) {
  const ear = k.bind('Ear' + sideName(s), head, [s * x, y, z]), mx = (x + tx) / 2 + 2, my = (y + ty) / 2;
  k.line(ear, tone, [[s * x, y, z, wide], [s * mx, my, (z + tz) / 2, wide * .84], [s * tx, ty, tz, wide * .16]], 'coat', { flat: .42, face: [s * .18, .1, 1], rows: 6, sides: 12 });
  k.line(ear, lining, [[s * x, y + 3, z + wide * .24, wide * .62], [s * mx, my, (z + tz) / 2 + wide * .26, wide * .5], [s * (mx + tx) / 2, (my + ty) / 2 + 1, tz + wide * .1, wide * .12]], 'velour', { flat: .34, face: [s * .18, .1, 1], rows: 5, sides: 10 });
}

// A holiday hat, fitted to the top of any head.
export function hat(k, head, [x, y, z, fit = 1], costume, { trim, bonnet }) {
  const top = k.bind('Hat', head, [x, y, z]), at = (dx, dy, dz, w) => [x + dx * fit, y + dy * fit, z + dz * fit, ...(w ? [w * fit] : [])];
  if (bonnet) {
    k.line(top, 'b3202b', [at(1, -2, -1, 29), at(-7, 9, -2, 20), at(-23, 14, -3, 10), at(-35, 5, 0, 4.6)], 'velour', { cap: .12 });
    k.ball(top, 'fff8e8', at(2, -4, 2), [36, 8.6, 31].map(n => n * fit), .3, 'wool');
    k.ball(top, 'fff8e8', at(-36, 2, 3), [9.4, 9.4, 9.4].map(n => n * fit), 0, 'wool');
    return;
  }
  k.ball(top, costume === 'halloween' ? 'd98238' : trim, at(2, 0, -5), [29, 12.5, 24].map(n => n * fit), .3, 'knit');
  k.ball(top, 'dcc08c', at(-2.5, 13, -5), [5.4, 5.4, 5.4].map(n => n * fit), 0, 'wool');
}
