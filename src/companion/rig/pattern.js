/*
 * MOVO Atelier. Original Y-up pattern in millimetres. Shapes attach to named
 * joints in rest space, shared by the mobile skin, Blender and GLB exporter.
 * Nothing in a model, material or clip is derived from financial text.
 */
export const palettes = {
  aries: ['fff0d6', 'ffe0bc', 'a96e47', 'ffac89', '196a46'],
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
const accents = { leaf: '196a46', sea: '17749d', plum: '894479', clay: 'b44727' };
const ink = '42252a', gold = 'ffbc48', ivory = 'fff8e8';
const sin = Math.sin, cos = Math.cos, tau = 2 * Math.PI;
const sideName = s => s < 0 ? 'Left' : 'Right';

export function pattern(sign = 'aries', accent, costume) {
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
    const size = !pair ? 1 : fish ? .59 : index ? .51 : .62;
    const origin = !pair ? [0, 0, 0] : fish ? (index ? [40, 3, 9] : [-38, 72, -10])
      : index ? [50, 0, 19] : [-42, 0, -14];
    const pos = a => a.map((n, k) => n * size + origin[k]);
    const bind = (id, parent, ...at) => add(prefix + id, parent, pos(at));
    const ball = (joint, color, at, radii, roll = 0, surface = 'felt', tilt = 0, yaw = 0) =>
      shapes.push({ joint, color, at: pos(at), radii: radii.map(n => n * size), roll, surface, tilt, yaw });
    const line = (joint, color, points, radius, surface = 'felt') =>
      shapes.push({ joint, color, points: points.map(p => [...pos(p.slice(0, 3)), (p[3] ?? radius) * size]), surface });
    const puff = (joint, color, x, y, z, r, a = 0) => ball(joint, color, [x, y, z], [r, r * .94, r * .96], a, 'wool');
    const main = index ? (fish ? 'ffc589' : '91bada') : coat;
    const face = index && fish ? ivory : skin;
    const base = bind('Base', 'Root', 0, 0, 0);
    const body = bind('Chest', base, 0, 23, 0);
    const head = bind('Head', body, 0, 86, 0);
    actors.push({ prefix, speed, sign, size });
    const animal = !fish && !claw;
    if (!fish) {
      ball(body, main, [0, 51, -3], [45, 43, 37], 0, 'wool');
      ball(body, face, [0, 46, 16], [33, 30, 23], 0, 'wool');
      if (sign === 'aries') {
        for (let i = 0; i < 10; i++) {
          const a = i * tau / 10;
          puff(body, coat, 32 * cos(a), 47 + 22 * sin(a), 15 - 4 * cos(2 * a), 14 + 2 * sin(i));
        }
      }
      for (const s of [-1, 1]) {
        const leg = bind('Foot' + sideName(s), base, 20 * s, 7, 7);
        ball(leg, main, [20 * s, 21, 6], [16, 19, 17], s * .08, 'wool');
        ball(leg, hoof, [21 * s, 10, 12], [15, 10, 18], 0, 'suede');
        line(leg, ink, [[21 * s, 6, 28], [21 * s, 10, 30], [21 * s, 14, 28]], .82);
        const arm = bind('Arm' + sideName(s), body, 37 * s, 69, 3);
        ball(arm, main, [43 * s, 55, 12], [14, 23, 15], s * .3, 'wool', -.42);
        const hand = bind('Hand' + sideName(s), arm, 49 * s, 42, 20);
        if (claw) {
          ball(hand, main, [59 * s, 46, 25], [19, 18, 16]);
          ball(hand, main, [72 * s, 59, 24], [11, 19, 10], -s * .19);
          ball(hand, main, [50 * s, 59, 25], [8, 14, 9], s * .26);
          for (let k = 0; k < 3; k++) {
            line(leg, main, [[34 * s, 43 - 7 * k, -13], [(65 - k * 8) * s, 33 - k * 6, -12], [(79 - k * 10) * s, 9, -2, 2]], 6);
          }
        } else {
          ball(hand, hoof, [49 * s, 39, 21], [12, 12, 13], s * .18, 'suede');
          ball(hand, face, [49 * s, 39, 32], [6, 4, 2], s * .25);
        }
      }
      const tail = bind('Scarf', body, 27, 77, 25);
      ball(body, scarf, [0, 78, 0], [49, 14, 43], -.045, 'knit');
      line(body, scarf, [[-40, 79, 20], [-23, 76, 37], [2, 74, 40], [25, 76, 34], [41, 80, 18]], 5, 'knit');
      ball(tail, scarf, [38, 62, 34], [10, 23, 6], .57, 'knit');
      ball(tail, scarf, [51, 68, 30], [8, 22, 5], 1.05, 'knit');
      for (let i = 0; i < 4; i++) line(tail, scarf, [[42 + i * 4, 51 + i * 2, 35], [46 + i * 4, 44 + i * 2, 35]], 1.35, 'knit');
      ball(body, scarf, [27, 76, 33], [13, 10, 11], .4, 'knit');
      ball(body, gold, [25, 74, 43], [5.4, 5.4, 2.7], 0, 'satin');
      ball(body, ivory, [24, 76, 45], [1.7, 1.7, .8]);
    }
    // The forehead and chin overlap the ruff. Eye pivots sit inside the face
    // so gaze and lids can move independently of the skull.
    ball(head, main, [0, 128, -3], [66, 58, 52], 0, fish ? 'satin' : 'wool');
    ball(head, face, [0, 120, 24], [52, 39, 39], 0, 'suede');
    for (const s of [-1, 1]) {
      const side = sideName(s);
      if (animal) {
        const ear = bind('Ear' + side, head, s * 48, 119, 11);
        const down = sign === 'aries' || sign === 'capricorn';
        const x = down ? 61 : 56, y = down ? 106 : 159;
        ball(ear, main, [s * x, y, 16], [14, 23, 10], down ? s * .76 : -s * .67, 'wool');
        ball(ear, blush, [s * x, y, 23], [8, 17, 5], down ? s * .76 : -s * .67, 'suede');
      }
      if (sign === 'aries') {
        const curl = [];
        for (let j = 0; j <= 84; j++) {
          const p = j / 84, a = p * 8.85 - .73;
          const r = 30 * (1 - p) + 3.5;
          curl.push([s * (66 - r * cos(a)), 144 + r * sin(a), 4 + 26 * Math.sqrt(p),
            (14.2 - 9.9 * p) * (1 + .085 * cos(28 * Math.PI * p))]);
        }
        line(head, 'c78346', curl, 11, 'horn');
      }
      ball(head, blush, [s * 32, 109, 53], [9.3, 4.8, 2.4], s * .06, 'suede', .21, s * .51);
      for (const k of [0, 1]) ball(head, 'ffe2c5', [s * (30 + k * 4), 110 - k, 56 - k * 2], [1.18, 1.15, .74]);
      const eye = bind('Eye' + side, head, s * 21, 123, 59.5);
      ball(eye, '482c29', [s * 21, 123, 59.5], [8.5, 10, 6], -s * .08, 'glass', 0, s * .28);
      const pupil = bind('Pupil' + side, eye, s * 21, 123, 63);
      ball(pupil, '21161b', [s * 21, 124, 62.2], [6.8, 8, 4], 0, 'glass');
      ball(pupil, 'ffffff', [s * 21 - 2.8, 127, 65.4], [2.6, 2.6, 1.35], 0, 'shine');
      ball(pupil, 'ffe6c3', [s * 21 + 2.2, 120, 65.4], [1.15, 1.15, .86], 0, 'shine');
      const lid = bind('Lid' + side, head, s * 21, 122, 61);
      line(lid, ink, [[s * 13, 122, 62.5], [s * 20, 120, 62], [s * 25, 120.5, 60], [s * 30, 123, 57]], 1.5);
      const brow = bind('Brow' + side, head, s * 21, 138, 56);
      line(brow, '7b4733', [[s * 15, 138, 58, 1.3], [s * 21, 140, 56, 1.85], [s * 27, 139, 53, 1.2]], 1.4);
    }
    ball(head, 'a35947', [0, 115, 63], [5.2, 3.9, 3.2], 0, 'suede');
    ball(head, 'ffc89d', [-1.2, 116.4, 65.9], [1.8, .9, .52]);
    const mouth = bind('Mouth', head, 0, 106, 61);
    line(mouth, ink, [[-7.4, 109, 61], [-4.2, 105.7, 61], [0, 104.7, 60.6], [4.2, 105.7, 61], [7.4, 109, 61]], 1.28);
    const open = bind('Voice', head, 0, 106, 61);
    ball(open, '6c2e37', [0, 106, 62], [7.5, 6.9, 2.4]);
    ball(open, 'f79385', [0, 103, 64], [4, 2.25, 1]);
    if (sign === 'aries') {
      for (let k = 0; k < 16; k++) {
        const a = k * tau / 16;
        puff(head, k % 2 ? 'fff0d7' : 'fff4df', 48 * cos(a), 135 + 39 * sin(a), 8, 20 + 3 * sin(3 * a));
      }
      for (let k = -3; k <= 3; k++) {
        puff(head, k % 2 ? 'fff3da' : 'ffecd0', k * 14, 166 - k * k * 1.7, 36 - k * k * .8, 15 - Math.abs(k) * .7);
      }
      puff(head, 'fff6de', -9, 180, 19, 19);
      puff(head, 'fff1d6', 12, 179, 19, 17);
      line(head, 'fff7e2', [[-18, 171, 46, 9], [-5, 177, 50, 11], [10, 170, 51, 10], [10, 159, 51, 8], [0, 155, 51, 7], [-4, 162, 51, 5], [1, 165, 51, 2]], 8, 'wool');
    }
    // Silhouette and secondary joints are specific to each Zodiac guardian.
    if (sign === 'taurus' || sign === 'capricorn') {
      const goat = sign === 'capricorn';
      for (const s of [-1, 1]) {
        line(head, goat ? '996145' : 'ffe1a5', [[35 * s, 153, 0, 14], [49 * s, 175, -4, 12], [(goat ? 46 : 71) * s, 189, -12, 8],
          [(goat ? 35 : 78) * s, goat ? 202 : 207, -15, 1]], 8, 'horn');
        puff(head, ivory, 9 * s, 168, 35, 11);
        if (goat) ball(head, ivory, [7 * s, 87, 44], [10, 14, 8], -s * .4, 'wool');
        else ball(head, 'ffbb96', [s * 13, 110, 57], [13, 8, 4], s * .1, 'suede');
      }
      if (!goat) {
        for (const s of [-1, 1]) ball(head, '885546', [s * 13, 112, 61], [2, 2.8, 1.5], s * .2);
        ball(body, gold, [0, 64, 42], [9, 10, 6], 0, 'satin');
      }
    }
    if (sign === 'cancer') {
      for (const s of [-1, 1]) {
        const stalk = bind('Ear' + sideName(s), head, s * 22, 169, 0);
        line(stalk, main, [[s * 22, 169, 2], [s * 35, 192, 2]], 4);
        puff(stalk, 'ff987b', s * 35, 192, 2, 7);
        for (let k = 0; k < 3; k++) ball(head, 'ffb088', [s * (21 + k * 9), 160 - k * 4, 36], [3, 3, 3]);
      }
    }
    if (sign === 'leo' || sign === 'virgo') {
      const garden = sign === 'virgo';
      const crest = bind('Crest', head, 0, 132, 0);
      for (let k = 0; k < 18; k++) {
        const a = k * tau / 18;
        const color = garden ? ['689461', '95b855', 'b4ce77'][k % 3] : ['bb4d21', 'e87029', 'ed8a35'][k % 3];
        ball(crest, color, [63 * cos(a), 132 + 53 * sin(a), 2 - (k % 2) * 5], [16, 25 + k % 4, 22], a - 1.38, 'wool');
      }
      if (garden) {
        for (const s of [-1, 1]) ball(head, '36774a', [s * 16, 190, 15], [10, 22, 6], -s * .91);
        for (let k = 0; k < 5; k++) {
          const a = k * tau / 5;
          ball(head, ivory, [32 + 12 * cos(a), 166 + 12 * sin(a), 43], [7, 10, 5], a - 1.57);
        }
        puff(head, gold, 32, 166, 48, 7);
      } else for (const s of [-1, 1]) {
        ball(head, 'ffe5ae', [s * 12, 109, 57], [11, 9, 5], 0, 'wool');
        for (let k = 0; k < 3; k++) ball(head, 'c48643', [s * (10 + k * 3), 111 - k % 2 * 3, 62], [1.1, 1.1, 1.1]);
      }
    }
    if (sign === 'scorpio') {
      const tail = bind('Tail', body, 30, 38, -25);
      for (let k = 0; k < 10; k++) {
        const a = k / 9 * 2.9 - 1.17;
        ball(tail, k % 2 ? '624386' : main, [32 + 57 * cos(a), 113 + 78 * sin(a), -24], [15, 17, 14], a);
      }
      line(tail, 'eeaa82', [[24, 191, -24, 10], [6, 193, -19, 8], [-6, 186, -15, 1]], 8);
    }
    if (sign === 'sagittarius') {
      const bow = bind('Bow', body, -49, 47, 13);
      line(bow, gold, [[-65, 18, 28], [-88, 38, 30], [-92, 83, 22], [-76, 111, 17]], 4, 'satin');
      line(bow, ivory, [[-65, 18, 28], [-51, 52, 37], [-76, 111, 17]], .95);
      line(body, 'a9783c', [[30, 24, -33], [83, 150, -33]], 3);
      for (let k = 0; k < 3; k++) ball(body, '45acb3', [81 + k * 3, 140 + k * 7, -33], [11, 6, 3], .2);
      for (const s of [-1,1]) ball(head, main, [s * 34, 175, 5], [13, 27, 11], -s * .35);
    }
    if (sign === 'libra') {
      const beam = bind('Crest', head, 0, 186, 0);
      line(beam, gold, [[-84, 175, 2], [0, 194, 6], [84, 175, 2]], 3, 'satin');
      for (const s of [-1,1]) {
        line(beam, gold, [[68 * s, 142, 7], [82 * s, 175, 2], [96 * s, 142, 7]], 1);
        ball(beam, gold, [82 * s, 141, 7], [16, 6, 12], 0, 'satin');
        ball(head, ivory, [s * 27, 162, 30], [23, 15, 13], s * .38, 'wool');
      }
      puff(beam, gold, 0, 194, 6, 8);
    }
    if (sign === 'aquarius' || fish) {
      const fin = bind('Crest', head, 0, 159, -2);
      const finColor = index ? 'ea8977' : '3484ab';
      for (let k = 0; k < 4; k++) ball(fin, k % 2 ? main : finColor, [k * 14 - 17, 176 - 4 * k, 12], [10, 29, 11], -.45 - .21 * k, 'satin');
      for (const s of [-1, 1]) {
        const flipper = bind('Ear' + sideName(s), head, s * 53, 124, -7);
        for (let k = 0; k < 3; k++) ball(flipper, k % 2 ? main : finColor, [s * 67, 117 + k * 9, -8], [11, 26, 8], s * (1.1 + k * .4), 'satin');
        for (let k = 0; k < 3; k++) ball(head, ivory, [s * (34 + k * 5), 150 - k * k * 2, 38 - k], [3, 3, 3], 0, 'satin');
      }
      if (fish) {
        ball(body, main, [0, 79, -7], [38, 49, 28], 0, 'satin');
        const tail = bind('Tail', body, 0, 56, -8);
        for (const s of [-1,1]) {
          ball(tail, finColor, [s * 21, 31, -1], [16, 38, 9], s * .78, 'satin');
          ball(tail, main, [s * 17, 31, 5], [8, 28, 6], s * .6, 'satin');
        }
      } else {
        ball(body, '287caa', [-31, 47, 41], [21, 22, 15], .38, 'satin');
        ball(body, '79dcde', [-39, 65, 45], [17, 6, 11], .38, 'satin');
        line(body, '85ecec', [[-51, 61, 42], [-64, 61, 46], [-69, 38, 41, 2]], 5, 'satin');
      }
    }
    if (sign === 'gemini' || sign === 'sagittarius') {
      for (let k = 0; k < 5; k++) {
        const a = k * tau / 5;
        ball(head, index ? ivory : gold, [14 * sin(a), 166 + 14 * cos(a), 42], [7, 14, 6], -a, 'satin');
      }
      ball(head, index ? ivory : gold, [0, 166, 42], [13, 13, 7], 0, 'satin');
    }
    if (costume) {
      const hat = bind('Hat', head, -20, 169, 21);
      if (costume === 'christmas' && sign === 'aries') {
        line(hat, 'bd2d35', [[-19, 177, 15, 35], [-27, 194, 14, 21], [-46, 200, 11, 10], [-59, 188, 16, 4]], 8);
        ball(hat, ivory, [-18, 176, 21], [43, 12, 32], .14, 'wool');
        puff(hat, ivory, -59, 188, 19, 12);
      } else {
        const tint = costume === 'halloween' ? 'e27b23' : scarf;
        ball(hat, tint, [-22, 178, 25], [32, 14, 25], .32, 'knit');
        puff(hat, gold, -28, 192, 25, 5);
      }
    }
  }
  return { joints, shapes, actors };
}
