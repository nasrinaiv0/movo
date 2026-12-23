/*
 * The previous design. It stands in for every sign that has no recipe in guardians.js yet; delete it with the last one.
 * MOVO Atelier. Original Y-up pattern in millimetres. Shapes attach to named
 * joints in rest space, shared by the mobile skin, Blender and GLB exporter.
 * Nothing in a model, material or clip is derived from financial text.
 */
import { blend, ellipsoid } from './form.js';

const palettes = {
  aries: ['fcf3e4', 'fbe7d6', '74492f', 'f8b3a2', '196a46'],
  taurus: ['bf7546', 'ffda9e', '73402b', 'ff9377', '2e8272'],
  gemini: ['fac86e', 'ffdfb8', '8c4c42', 'ff9982', '426ba8'],
  cancer: ['ed6250', 'ffb28c', 'b4333e', 'f65d52', '256285'],
  leo: ['f8af42', 'ffdca6', '9f4824', 'fc8860', '258866'],
  virgo: ['99b66d', 'ffe2bb', '5a6842', 'ffad8d', 'b8554c'],
  libra: ['bb9cdb', 'fff1d7', '755289', 'ffa28e', '6b49a2'],
  scorpio: ['8366aa', 'e3ceeb', '4d3463', 'fa8aa1', '2e7584'],
  sagittarius: ['b97149', 'ffe2bd', '65384a', 'ff9973', '274477'],
  capricorn: ['cbab8c', 'fff3d9', '755341', 'efa68d', '147e85'],
  aquarius: ['75cbd6', 'ddfbfc', '347395', 'f79c99', '3458b5'],
  pisces: ['48b6ad', 'd2f6e8', '326875', 'f29785', '38668f'],
};
// Where an eye sits on the face, before scaling.
const EYE = [21, 118];
// How softly the body, shoulders and hips melt together, in millimetres.
const TRUNK = 3;
const accents = { leaf: '196a46', sea: '17749d', plum: '894479', clay: 'b44727' };
const ink = '42252a', gold = 'ffbc48', ivory = 'fff8e8';
const sin = Math.sin, cos = Math.cos, tau = 2 * Math.PI;
const sideName = s => s < 0 ? 'Left' : 'Right';

export function classic(sign = 'aries', accent, costume) {
  if (!Object.hasOwn(palettes, sign)) throw new RangeError('invalid_companion');
  const joints = [], shapes = [], actors = [];
  const pair = sign === 'gemini' || sign === 'pisces';
  const add = (id, parent, at) => { joints.push({ id, parent, at }); return id; };
  add('Root', null, [0, 0, 0]);
  const [coat, skin, hoof, blush, trim] = palettes[sign];
  const scarf = Object.hasOwn(accents, accent) ? accents[accent] : trim;
  for (let index = 0; index < (pair ? 2 : 1); index++) {
    const prefix = index ? 'Twin' : '';
    const speed = 0.85 + Object.keys(palettes).indexOf(sign) * .035 + index * .18;
    const fish = sign === 'pisces';
    const claw = sign === 'cancer' || sign === 'scorpio';
    const size = !pair ? 1.06 : fish ? .72 : index ? .66 : .8;
    const origin = !pair ? [0, 0, 0] : fish ? (index ? [44, -4, 9] : [-41, 71, -10])
      : index ? [54, 0, 19] : [-44, 0, -14];
    const pos = a => a.map((n, k) => n * size + origin[k]);
    const bind = (id, parent, ...at) => add(prefix + id, parent, pos(at));
    // `more` may add a group (balls that melt into one soft surface), a pile length, a cup or an eye number.
    const ball = (joint, color, at, radii, roll = 0, surface = 'felt', tilt = 0, yaw = 0, more) =>
      shapes.push({ joint, color, at: pos(at), radii: radii.map(n => n * size), roll, surface, tilt, yaw, scale: size, ...more });
    const line = (joint, color, points, radius, surface = 'ink', more) =>
      shapes.push({ joint, color, points: points.map(p => [...pos(p.slice(0, 3)), (p[3] ?? radius) * size]), surface, scale: size, ...more });
    // Shapes that share a joint and a surface melt together, so limbs and cheeks have no seams.
    const soft = (joint, color, at, radii, roll = 0, tilt = 0, blend = 5, surface = pelt, group = joint) =>
      ball(joint, color, at, radii, roll, surface, tilt, 0, { group: prefix + group + '-' + surface, soft: blend * size });
    // Shoulders and hips melt into the body and bend with it. The limb below starts from a hidden copy of the same ball,
    // so it flows out of the joint without ever sticking to the body when it is raised.
    const socket = (id, color, at, radii, blend = 4) => {
      soft(id, color, at, radii, 0, 0, TRUNK, pelt, 'trunk');
      soft(id, color, at, radii, 0, 0, blend);
      shapes[shapes.length - 1].ghost = true;
    };
    const curl = (joint, color, x, y, z, r) => soft(joint, color, [x, y, z], [r, r * .92, r * .94], 0, 0, 1.5, 'wool');
    // Colour that changes softly within one surface: blush and markings.
    const paint = (joint, color, at, radii, strength) =>
      shapes.push({ joint, color, at: pos(at), radii: radii.map(n => n * size), paint: strength });
    const main = index ? (fish ? 'f6b98a' : '91bada') : coat;
    const light = index && fish ? ivory : skin;
    const pelt = fish ? 'scale' : claw ? 'shell' : 'coat';
    const ram = sign === 'aries', bull = sign === 'taurus', goat = sign === 'capricorn';
    const hooved = ram || bull || goat;
    const base = bind('Base', 'Root', 0, 0, 0);
    const body = bind('Chest', base, 0, 23, 0);
    const head = bind('Head', body, 0, 82, 0);
    actors.push({ prefix, speed, sign, size, plan: fish ? 'fish' : 'upright' });
    if (!fish) {
      // A pear-shaped toddler body, clearly narrower than the head, with slim limbs.
      soft(body, main, [0, 61, -1], [25, 22, 21.5], 0, 0, TRUNK, pelt, 'trunk');
      soft(body, main, [0, 42, 0], [30.5, 25.5, 27], 0, 0, TRUNK, pelt, 'trunk');
      ball(body, light, [0, 42, 12.4], [21, 22, 20], 0, 'velour');
      if (ram) {
        soft(body, coat, [0, 42, -1.5], [33.5, 28, 28], 0, 0, 1.5, 'wool');
        soft(body, coat, [0, 60, -2], [28, 22, 23.4], 0, 0, 1.5, 'wool');
        for (let i = 0; i < 17; i++) {
          const a = i * tau / 17;
          curl(body, i % 3 ? coat : 'fff8ec', 25.5 * cos(a), 43.5 + 22 * sin(a), 15 - 3 * cos(2 * a), 7.2 + sin(i * 2.4));
        }
      }
      for (const s of [-1, 1]) {
        const leg = bind('Foot' + sideName(s), base, 15 * s, 12, 3);
        socket(leg, main, [15 * s, 20, 1], [11.4, 15, 12], 3);
        const arm = bind('Arm' + sideName(s), body, 25 * s, 66, 2);
        socket(arm, main, [26.5 * s, 63, 2.5], [8.6, 9, 9.2]);
        soft(arm, main, [34.5 * s, 51, 6], [8.4, 19, 9], s * .5, -.16, 4);
        const hand = bind('Hand' + sideName(s), arm, 41 * s, 38, 10);
        if (hooved) {
          // Two rounded toes, like a real cloven hoof.
          for (const k of [-1, 1]) {
            ball(leg, hoof, [(16 + 5.4 * k) * s, 7.6, 7], [7.2, 7.8, 13.5], 0, 'suede', 0, k * s * .1, { group: leg + '-hoof', soft: 1.2 * size });
            ball(hand, hoof, [(43 + 4 * k) * s, 34 + k, 11], [5.6, 9, 8.6], s * .42, 'suede', 0, 0, { group: hand + '-hoof', soft: 1.2 * size });
          }
        } else if (claw) {
          ball(leg, hoof, [16.5 * s, 8.6, 9], [12.5, 8.8, 15.5], 0, 'shell');
          for (const [x, y, radii, roll] of [[47, 35, [12, 11, 10], 0], [57, 48, [6, 14, 7], -.16], [43.5, 49, [4.8, 10, 6], .3]]) {
            ball(hand, main, [x * s, y, 13], radii, roll * s, 'shell', 0, 0, { group: hand + '-claw', soft: 2 * size });
          }
          for (let k = 0; k < 2; k++) {
            line(leg, main, [[24 * s, 34 - 8 * k, -10, 4.2], [(45 - k * 7) * s, 29 - k * 8, -10, 3.8], [(55 - k * 8) * s, 7, -4, 1.4]], 3.8, 'shell');
          }
        } else {
          soft(leg, main, [16 * s, 8, 7], [11, 8, 14.5], 0, 0, 3);
          soft(hand, main, [42.5 * s, 35, 10], [9.8, 10.4, 9.8]);
          // Paw pads, seen when it waves.
          ball(hand, light, [42.6 * s, 36, 17.8], [5.4, 4.6, 2.8], 0, 'velour');
          for (const k of [-1, 0, 1]) ball(hand, light, [(43.6 + 5 * k) * s, 29.4 + k * 1.4 + (k ? .6 : 0), 16.6 - (k ? .6 : 0)], [2, 2.3, 1.7], 0, 'velour');
        }
      }
      // A light knitted scarf: one loose wrap, a small knot and two short tails.
      const tail = bind('Scarf', body, 15, 69, 24);
      line(body, scarf, Array.from({ length: 21 }, (_, k) => {
        const a = .55 + k / 20 * tau;
        return [28.5 * sin(a), 71.5 - 3 * cos(a) + sin(k * 1.7) * .3, 25.5 * cos(a)];
      }), 5.8, 'knit', { rows: 3 });
      ball(body, scarf, [15.5, 68.5, 25], [7.2, 6.8, 5.6], .3, 'knit');
      const strip = (points, end, slant) => {
        line(tail, scarf, points, 6, 'knit', { flat: .34, face: [.16, .1, 1], rows: 6 });
        for (let k = -2; k <= 2; k++) {
          const x = end[0] + k * 2.3 * cos(slant), y = end[1] + k * 2.3 * sin(slant);
          line(tail, scarf, [[x, y, end[2], 1], [x + .8 * sin(slant) + k * .2, y - 3, end[2] + .4, 1.05], [x + 1.4 * sin(slant) + k * .3, y - 5.6, end[2], .7]], 1, 'knit', { fur: .4 });
        }
      };
      if (!claw) strip([[20, 68, 26, 4.4], [27, 62, 25.6, 5.4], [32, 55, 24, 5.9], [35, 49, 22.4, 6]], [36, 47.5, 22], .55);
      strip([[16, 65, 28.5, 4.4], [18, 57, 30.5, 5.6], [19.5, 48, 31.4, 6.1], [20.5, 41, 31, 6.2]], [20.8, 39, 30.8], .12);
      ball(body, gold, [15.5, 68.6, 30.6], [3, 3, 1.5], 0, 'metal');
    }
    // One round head with soft cheeks. The coat runs over the whole face; only the muzzle is lighter.
    const melt = fish ? 3.5 : 7;
    const skull = [[0, 125, -1, 52, 44, 44], [0, 112, 2, 49, 31, 41]];
    const facing = ram ? 'velour' : pelt;
    const tone = ram ? skin : main;
    for (const [x, y, z, ...r] of skull) soft(head, tone, [x, y, z], r, 0, 0, melt, facing, fish ? 'trunk' : head);
    // Depth of that surface, so every feature sits on the face whatever its shape.
    const form = skull.map(([x, y, z, ...radii]) => ellipsoid({ at: [x, y, z], radii }));
    const on = (x, y, lift = 0) => {
      const p = [x, y, 70];
      for (let i = 0; i < 24; i++) p[2] -= .8 * blend(form, p, melt, [], []);
      return p[2] + lift;
    };
    const animal = !fish && !claw;
    const snout = !animal ? null : bull ? [0, 100, 40, 22.5, 13.5, 15] : ram ? [0, 101.5, 40, 16.5, 12, 14] : [0, 101.5, 40.5, 18.5, 13, 14.5];
    if (snout) ball(head, bull ? 'f4cba9' : ram ? 'fff1e2' : light, snout.slice(0, 3), snout.slice(3), 0, 'velour');
    const front = (x, y, lift = 0) => {
      if (!snout) return on(x, y, lift);
      const [, cy, cz, rx, ry, rz] = snout;
      return Math.max(on(x, y), cz + rz * Math.sqrt(Math.max(0, 1 - (x / rx) ** 2 - ((y - cy) / ry) ** 2))) + lift;
    };
    for (const s of [-1, 1]) {
      const side = sideName(s);
      if (hooved) {
        // Leaf-shaped ears, held out to the side.
        const ear = bind('Ear' + side, head, s * 46, 124, 2);
        const lean = s * (bull ? 1.42 : 1.12), x = s * (ram ? 58 : 60), y = bull ? 128 : ram ? 113 : 121;
        ball(ear, main === coat && ram ? 'fbeee0' : main, [x, y, 2], [9.6, 18, 6.2], lean, 'velour', 0, s * .2);
        ball(ear, blush, [x, y - .4, 6.4], [6, 13, 3], lean, 'velour', 0, s * .2);
      } else if (animal && sign !== 'aquarius') {
        const tall = sign === 'sagittarius';
        const ear = bind('Ear' + side, head, s * (tall ? 27 : 36), 162, 0);
        const at = tall ? [s * 32, 173, 0] : [s * 39.5, 163, sign === 'leo' ? 9 : 0];
        const lean = tall ? -s * .3 : -s * .62;
        ball(ear, main, at, tall ? [9.4, 18, 7] : [15, 15.5, 8], lean, 'coat');
        ball(ear, tall ? light : blush, [at[0], at[1] - 1, at[2] + (tall ? 4.6 : 5.6)], tall ? [5.4, 12.4, 3.4] : [9.4, 9.8, 4], lean, 'velour');
      }
      paint(head, blush, [s * 34, 103, 34], [10.5, 7.5, 14], ram ? .6 : .4);
      const eye = bind('Eye' + side, head, s * EYE[0], EYE[1], on(EYE[0], EYE[1]) - 4);
      // The eye's own colour is its lid. The white, the iris and the lash are drawn by the material.
      ball(eye, tone, [s * EYE[0], EYE[1], on(EYE[0], EYE[1]) - 2.2], [12.6, 14.2, 8], -s * .04, 'glass', 0, s * .3, { eye: index * 2 + (s < 0 ? 1 : 2) });
      const lid = bind('Lid' + side, head, s * EYE[0], EYE[1] - 1, on(...EYE));
      line(lid, ink, [[10.5, 118.6, .6], [15, 115, 1.2], [21, 113.6, 1.4], [27, 115, 1.2], [31.5, 118.6, .6]].map(([x, y, r]) => [s * x, y, on(x, y, 1.4), r]), 1.2);
      const brow = bind('Brow' + side, head, s * 22, 139, on(22, 139));
      line(brow, ram ? 'c29a76' : hoof, [[17, 138.8, 1.1], [22, 140.6, 1.8], [27.5, 139, 1.1]].map(([x, y, r]) => [s * x, y, on(x, y, .5), r]), 1.8, 'velour');
      if (bull) ball(head, '9a5f48', [s * 7.6, 105.5, front(7.6, 105.5, -.7)], [2.6, 1.9, 1.6], s * .4, 'suede');
    }
    if (animal && !bull) ball(head, ram ? 'c98374' : '4a3030', [0, 109.4, front(0, 109.4, .4)], [6.6, 4.7, 4.2], 0, 'nose');
    // A small smile. The open mouth hangs from the same line.
    const smile = bull ? 98 : 99.6;
    const mouth = bind('Mouth', head, 0, smile, front(0, smile));
    if (animal && !bull) line(head, ink, [[0, 106, front(0, 106, .1), .6], [0, smile + 1.6, front(0, smile + 1.6, .1), .6]], .6);
    shapes.push({ joint: head, at: pos([0, smile - 1, front(0, smile) - 2]), radii: [12, 7, 5].map(n => n * size), bare: true });
    line(mouth, ink, [[-10.4, 4, .5], [-8.4, .8, .8], [-4.4, -.8, .8], [0, 1.2, .8], [4.4, -.8, .8], [8.4, .8, .8], [10.4, 4, .5]]
      .map(([x, y, r]) => [x, smile + y, front(x, smile + y, .25), r]), .8);
    const open = bind('Voice', head, 0, smile, front(0, smile) - 1);
    ball(open, '6b1f2a', [0, smile + .2, front(0, smile - 3) - .8], [7.6, 8.8, 2.4], 0, 'satin', 0, 0, { cup: .1 });
    ball(open, 'ee8a86', [0, smile - 4.6, front(0, smile - 3) + .5], [4.7, 3.1, 1.9], 0, 'satin');
    if (ram) {
      // Compact wool: a neat cap that frames the face, with a few loose curls on the brow.
      const wool = i => i % 2 ? 'fbf1df' : 'fff9ee';
      for (let k = 0; k < 15; k++) {
        const a = -.42 + k * (Math.PI + .84) / 14;
        curl(head, wool(k), 46.5 * cos(a), 133 + 39 * sin(a), 5, 11.4 + 1.3 * sin(3 * a + 1));
      }
      for (let k = 0; k < 11; k++) {
        const a = .06 + k * (Math.PI - .12) / 10;
        curl(head, wool(k + 1), 35 * cos(a), 142 + 29 * sin(a), 24, 10.2 + sin(k * 2.1));
      }
      for (const [x, y, z, r] of [[-14, 163, 34, 8.6], [0, 166, 36, 9.4], [14, 163, 34, 8.6], [-7, 155.5, 41, 6.6], [6, 156, 41, 6.8], [0, 177, 16, 11]]) curl(head, 'fffaf0', x, y, z, r);
      soft(head, coat, [0, 137, -14], [49, 42, 38], 0, 0, 1.5, 'wool');
      for (const s of [-1, 1]) {
        // One neat turn: out of the wool, back, down and forward beside the cheek.
        const horn = Array.from({ length: 41 }, (_, j) => {
          const p = j / 40, a = .5 + p * 5.6, r = 16.5 * (1 - p) ** .65 + 4.6;
          return [s * (56 - r * cos(a) + 5 * p), 143 + r * sin(a), 2 + 20 * p, 8.8 * (1 - p) ** .62 + 1];
        });
        line(head, 'd3b48b', horn, 8, 'horn', { rings: 12, rows: 2.4 });
      }
    }
    // Silhouette and secondary joints are specific to each Zodiac guardian.
    if (bull || goat) {
      for (const s of [-1, 1]) {
        line(head, goat ? 'a98264' : 'f5e3c2', goat
          ? [[21 * s, 164, 4, 7.4], [27 * s, 180, -2, 6.2], [36 * s, 192, -12, 4.2], [45 * s, 196, -22, 1]]
          : [[35 * s, 158, 0, 7.6], [48 * s, 166, 0, 6.6], [56 * s, 178, 2, 4.4], [55 * s, 190, 4, 1]], 6, 'horn', { rings: goat ? 7 : 0 });
      }
      for (const [x, y, roll] of [[-6, 170, .55], [6, 171, -.5], [0, 173, .05]]) soft(head, bull ? 'e6b57c' : ivory, [x, y, 14], [5.4, 9.6, 6], roll, 0, 2, 'mane');
      if (goat) for (const [y, r] of [[92, 6], [86, 4.2]]) soft(head, ivory, [0, y, 42], [r, r * 1.3, r * .8], 0, 0, 2.4, 'mane');
      else {
        ball(body, gold, [0, 61.5, 27], [5, 5.4, 4.4], 0, 'metal');
        ball(body, '7a4b1d', [0, 58.8, 30.4], [2.2, .8, 1], 0, 'ink');
      }
    }
    if (sign === 'cancer') {
      for (const s of [-1, 1]) {
        const stalk = bind('Ear' + sideName(s), head, s * 20, 168, 0);
        line(stalk, main, [[s * 19, 168, 2], [s * 24, 178, 2], [s * 27, 186, 2]], 3);
        soft(stalk, 'ff9c82', [s * 27.5, 188, 2], [5.4, 5.4, 5.4]);
        for (let k = 0; k < 3; k++) paint(head, 'c93a35', [s * (15 + k * 8), 153 - k * 4, 34], [2.6, 2.6, 9], .5);
      }
    }
    if (sign === 'leo') {
      const crest = bind('Crest', head, 0, 130, 0);
      for (let k = 0; k < 16; k++) {
        const a = k * tau / 16 + .1;
        soft(crest, ['c9622a', 'dd7a30'][k % 2], [51 * cos(a), 127 + 45 * sin(a), -5 - (k % 2) * 3], [12.5, 18.5, 14], a - 1.57, 0, 2.2, 'mane');
      }
      for (const [x, y, roll] of [[-6, 174, .5], [6, 175, -.45], [0, 178, 0]]) soft(head, 'dd7a30', [x, y, 14], [5.6, 11, 6], roll, 0, 2, 'mane');
      for (const s of [-1, 1]) for (let k = 0; k < 3; k++) ball(head, 'b98457', [s * (8.8 + k * 2.6), 104.4 - k % 2 * 2.4, front(8.8 + k * 2.6, 104.4 - k % 2 * 2.4, -.1)], [.75, .75, .5], 0, 'ink');
      const tuft = bind('Tail', body, 20, 30, -20);
      line(tuft, main, [[18, 28, -18, 4], [40, 26, -20, 3.6], [52, 40, -18, 3.4], [50, 55, -16, 3.2]], 3.6, 'coat');
      soft(tuft, 'c9622a', [49, 61, -16], [7, 10, 7], .2, 0, 2, 'mane');
    }
    if (sign === 'virgo') {
      // A leafy crown with one flower.
      const crest = bind('Crest', head, 0, 150, 0);
      for (let k = 0; k < 9; k++) {
        const a = .32 + k * (Math.PI - .64) / 8;
        ball(crest, ['6f9c5e', '97b765', '82aa5c'][k % 3], [47 * cos(a), 137 + 45 * sin(a), 4 - (k % 2) * 7], [8.4, 16, 4.4], a - 1.57, 'velour', -.12);
      }
      for (let k = 0; k < 5; k++) {
        const a = k * tau / 5 + .3;
        ball(head, ivory, [27 + 7.6 * cos(a), 162 + 7.6 * sin(a), on(27, 160, 3)], [4.8, 6.6, 2.8], a - 1.57, 'velour');
      }
      ball(head, gold, [27, 162, on(27, 160, 5)], [4.6, 4.6, 3.2], 0, 'velour');
    }
    if (sign === 'scorpio') {
      const tail = bind('Tail', body, 18, 32, -20);
      for (let k = 0; k < 13; k++) {
        const a = k / 12 * 2.75 - 1.1, r = 10.6 - k * .3;
        ball(tail, k % 2 ? '735795' : main, [27 + 46 * cos(a), 104 + 72 * sin(a), -22], [r, r * .98, r], a, 'shell', 0, 0, { group: tail, soft: 1.4 });
      }
      line(tail, 'e9b48e', [[14, 177, -22, 7], [2, 178, -19, 5.4], [-7, 171, -15, .9]], 6, 'horn');
    }
    if (sign === 'sagittarius') {
      const bow = bind('Bow', body, -44, 40, 13);
      line(bow, 'a87446', [[-46, 12, 20, 1.6], [-63, 26, 22, 3], [-66, 58, 18, 3], [-54, 80, 14, 1.5]], 3, 'horn');
      line(bow, ivory, [[-46, 12, 20], [-54, 80, 14]], .6);
      line(body, 'b58a52', [[20, 30, -26], [46, 92, -26], [58, 122, -26]], 1.8, 'horn');
      for (let k = 0; k < 3; k++) ball(body, '62b0b2', [56 + k * 2.4, 112 + k * 5.6, -26], [7, 3.8, 2], .4, 'velour');
      for (const [x, y, roll] of [[-5, 172, .5], [6, 173, -.4], [0, 176, 0]]) soft(head, hoof, [x, y, 12], [5.2, 10, 6], roll, 0, 2, 'mane');
    }
    if (sign === 'libra') {
      const beam = bind('Crest', head, 0, 176, 0);
      line(beam, gold, [[-56, 172, 2], [-28, 177, 3], [0, 179, 4], [28, 177, 3], [56, 172, 2]], 1.9, 'metal');
      for (const s of [-1, 1]) {
        line(beam, gold, [[47.5 * s, 151, 4], [56 * s, 172, 2], [64.5 * s, 151, 4]], .7, 'metal');
        ball(beam, gold, [56 * s, 150, 4], [11, 5.4, 8.5], 0, 'metal', 0, 0, { cup: .15 });
      }
      ball(beam, gold, [0, 179, 4], [5, 5, 5], 0, 'metal');
    }
    if (sign === 'aquarius' || fish) {
      const fin = bind('Crest', head, 0, 159, -2);
      const finColor = index ? 'e58f7c' : fish ? '2f8f98' : '4a93b8';
      for (let k = 0; k < 3; k++) ball(fin, finColor, [k * 11 - 11, 176 - Math.abs(k - 1) * 4, 4], [6.6, 15 - Math.abs(k - 1) * 3, 5.4], .42 - .42 * k, 'satin');
      for (const s of [-1, 1]) {
        const flipper = bind('Ear' + sideName(s), head, s * 47, 124, -4);
        for (let k = 0; k < 3; k++) ball(flipper, finColor, [s * 57, 114 + k * 9, -4], [6.4, 15 - Math.abs(k - 1) * 2, 4.6], s * (1.95 - k * .42), 'satin');
        for (let k = 0; k < 3; k++) paint(head, finColor, [s * (22 + k * 6), 149 - k * k * 1.6, 34], [2.3, 2.3, 9], .6);
      }
      if (fish) {
        // One tapering body, two small side fins and a forked tail.
        soft(body, main, [0, 66, -2], [28, 32, 24], 0, 0, melt, pelt, 'trunk');
        soft(body, main, [0, 44, -4], [19, 26, 17], 0, 0, melt, pelt, 'trunk');
        ball(body, light, [0, 62, 5.4], [18.5, 23, 19.5], 0, 'velour');
        for (const s of [-1, 1]) ball(body, finColor, [s * 30, 64, 4], [6, 13, 4], s * .95, 'satin');
        const tail = bind('Tail', body, 0, 30, -6);
        for (const s of [-1, 1]) ball(tail, finColor, [s * 13, 13, -5], [9, 20, 4.6], s * .62, 'satin', 0, 0, { group: tail, soft: 2 * size });
      } else {
        // A small water jar, carried under the arm.
        ball(body, '5a9fc0', [-24, 40, 27], [12.5, 13, 10], .3, 'satin', 0, 0, { group: 'jar', soft: 2 });
        ball(body, '5a9fc0', [-27.5, 52, 28], [7, 5, 6], .3, 'satin', 0, 0, { group: 'jar', soft: 2 });
        ball(body, 'c4f0f2', [-28.6, 55.6, 28.4], [6, 1.8, 5], .3, 'satin');
      }
    }
    if (sign === 'gemini') {
      for (let k = 0; k < 5; k++) {
        const a = k * tau / 5;
        ball(head, index ? ivory : 'ffd884', [5.6 * sin(a), 153 + 5.6 * cos(a), on(0, 153, .6)], [3.4, 6.4, 2.4], -a, 'velour', 0, 0, { group: head + '-star', soft: 1.4 * size });
      }
    }
    if (costume) {
      const hat = bind('Hat', head, -20, 169, 21);
      if (costume === 'christmas' && sign === 'aries') {
        line(hat, 'b3202b', [[-19, 168, 20, 29], [-27, 179, 19, 20], [-43, 184, 18, 10], [-55, 175, 21, 4.6]], 8, 'velour', { cap: .12 });
        ball(hat, ivory, [-18, 166, 23], [36, 8.6, 31], .3, 'wool', 0, 0, { fur: 3 });
        ball(hat, ivory, [-56, 172, 24], [9.4, 9.4, 9.4], 0, 'wool', 0, 0, { fur: 3 });
      } else {
        const tint = costume === 'halloween' ? 'e27b23' : scarf;
        ball(hat, tint, [-18, 170, 16], [29, 12.5, 24], .3, 'knit');
        ball(hat, gold, [-22.5, 183, 16], [5.4, 5.4, 5.4], 0, 'wool', 0, 0, { fur: 2.4 });
      }
    }
  }
  return { joints, shapes, actors };
}
