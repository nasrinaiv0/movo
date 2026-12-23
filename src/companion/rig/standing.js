import { cos, list, sideName, sides, sin, tau } from './kit.js';
import { bow, face, hoof } from './parts.js';

// A ram's horn: one and a half turns beside the head, thick at the root. Its disc faces forward and out.
function ramHorn(k, head, tone, s, [x, y, z]) {
  const path = list(45, i => {
    const p = i / 44, a = .95 + p * 9.2, r = 22.5 * (1 - p) ** .9 + 1.6, u = r * cos(a), push = 12 * p - 3;
    return [s * (x - .8 * u + .6 * push), y + r * sin(a), z + .6 * u + .8 * push, 11.6 * (1 - p) ** .72 + 2.8];
  });
  k.line(head, tone, path, 'horn', { rings: 23, rows: 2.2 });
}

export function aries(k, c) {
  const base = k.bind('Base', 'Root', [0, 0, 0]), body = k.bind('Chest', base, [0, 44, -26]), head = k.bind('Head', body, [0, 84, 14]);
  const tone = i => i % 3 ? c.coat : c.tip;
  for (const z of [6, -16, -38]) k.trunk(body, c.coat, [0, 51, z], [31, 29, 26]);
  // Rows of hanging tufts, like shingles, from the belly to the back.
  [[27, 7, 25], [10, 9, 33], [-9, 9, 35], [-28, 9, 34], [-46, 7, 28]].forEach(([z, n, wide], ring) => list(n + 1, i => {
    const a = -.55 + (i + (ring % 2) * .5) / n * (tau / 2 + 1.1), out = [cos(a), sin(a), (z + 9) * .012];
    k.tuft(body, tone(i + ring), [wide * cos(a), 52 + (wide - 4) * sin(a), z], out, 11.4 + .8 * sin(i * 1.9 + ring), { fall: sin(a) > .75 ? [.3, -.2, 1] : [0, -1, 0], swirl: i % 2 ? .5 : -.45 });
  }));
  for (const [x, y] of [[-20, 70], [20, 70], [0, 70], [-11, 58], [12, 57], [-22, 50], [22, 50], [0, 45], [-11, 34], [11, 34]]) k.tuft(body, tone(x + y), [x, y, 33 - Math.abs(x) * .3], [x * .02, .1, 1], 10.8, { swirl: x < 0 ? .5 : -.5 });
  for (const [x, y] of [[0, 64], [-13, 54], [13, 54]]) k.tuft(body, c.tip, [x, y, -62], [x * .05, .3, -1], 11.5, { swirl: .5 });
  for (const s of sides) for (const [id, x, z, parent] of [['Arm', 18, 15, body], ['Foot', 20, -38, base]]) {
    const leg = k.bind(id + sideName(s), parent, [s * x, 40, z]);
    k.socket(leg, c.coat, [s * x, 34, z], [12, 14, 12.5], { blend: 3 });
    k.soft(leg, c.coat, [s * x, 22, z], [9.6, 13, 10], { blend: 3 });
    list(7, i => k.tuft(leg, tone(i), [s * x + 9.4 * sin(i * tau / 7), 21 + (i % 2) * 3, z + 9.8 * cos(i * tau / 7)], [sin(i * tau / 7), 0, cos(i * tau / 7)], 7.4, { swirl: i % 2 ? .4 : -.4 }));
    const foot = id === 'Arm' ? k.bind('Hand' + sideName(s), leg, [s * x, 14, z]) : leg;
    hoof(k, foot, [s * x, 6.6, z + 2], { tone: c.hoof, r: 11 });
  }
  const f = face(k, head, {
    skull: [[0, 123, 24, 41, 36, 35], [0, 111, 28, 39, 27, 33]], tone: c.light, eye: [21, 117, 5.8], brow: 'e6d3c0',
    nose: { tone: 'dc9a8c', y: 106.5 }, smile: 99, snout: { at: [0, 103, 50], radii: [14, 10.5, 11.5], tone: 'fbeee0' },
  });
  // A thick cap of wool, and a forelock that falls over the brow.
  k.soft(head, c.coat, [0, 131, 2], [42, 38, 37], { surface: 'wool', blend: 1.3 });
  list(12, i => { const a = -.5 + i * (tau / 2 + 1) / 11; k.tuft(head, tone(i), [43 * cos(a), 131 + 38 * sin(a), 8], [cos(a), sin(a), .1], 12.4, { fall: [cos(a) * .4, -1, 0], swirl: cos(a) < 0 ? .7 : -.7 }); });
  list(10, i => { const a = .12 + i * (tau / 2 - .24) / 9; k.tuft(head, tone(i + 1), [37 * cos(a), 138 + 31 * sin(a), 27], [cos(a), sin(a), .7], 12, { swirl: cos(a) < 0 ? .8 : -.8 }); });
  for (const [x, y, r, w, i] of [[-25, 152, 10.5, .9, 1], [-11, 156, 12, 1, 0], [5, 157, 12.5, -1, 1], [20, 153, 11, -.9, 0], [-17, 145, 8.6, .9, 2], [-2, 147, 9.6, 1.1, 1], [12, 146, 8.8, -1, 0]]) {
    k.tuft(head, i ? c.tip : c.coat, [x, y, f.on(Math.abs(x), y) + 2], [x * .015, .5, 1], r, { swirl: w });
  }
  for (const [x, z, w] of [[-14, 10, .9], [4, 14, -.8], [17, 4, .8], [0, -8, .8]]) k.tuft(head, c.tip, [x, 172 - Math.abs(x) * .3, z], [x * .03, 1, .3], 12, { fall: [w, -.3, .8], swirl: w });
  for (const s of sides) {
    ramHorn(k, head, c.horn, s, [51, 121, 20]);
    const ear = k.bind('Ear' + sideName(s), head, [s * 37, 103, 24]);
    k.ball(ear, c.light, [s * 46, 92, 28], [7.6, 14.6, 4.6], s * .72, 'velour', { yaw: s * .3 });
    k.ball(ear, c.blush, [s * 46.4, 91.2, 31], [4.6, 10.2, 2.8], s * .72, 'velour', { yaw: s * .3 });
  }
  bow(k, body, c.trim, { at: [0, 88, 17], r: [33, 36], drop: 16, thick: 4.4 }, { turn: -5 });
}
