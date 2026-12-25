/** @jest-environment node */
import { createHash } from 'crypto';
import { readFileSync } from 'fs';
import path from 'path';
import { engine, source } from './galaxyEngine.generated';
import { traits } from './galaxyStage';
import rigs from './galaxyRigs.json';

const SIGNS = Object.keys(rigs);
const CELL = 512, STEP = 1 / 30;
const colours = { speck: '#ffe09f', second: '#e2aa58', ink: '#2a1a3c' };
const PICKER = { scene: 0, width: 332, height: 150, figure: 116, rest: 160, ground: 142 };
const HOME = { scene: 1, width: 190, height: 160, figure: 100, rest: 65, ground: 122 };

/** Plays a scene and returns what the engine reports for every frame. */
async function play(sign, stage, seconds, hand = 1, step = STEP) {
  const { instance } = await WebAssembly.instantiate(Buffer.from(engine, 'base64'));
  const motion = instance.exports, memory = motion.memory.buffer;
  new Float32Array(memory, motion.traits(), 64).set(traits(rigs[sign], { width: 1536, height: 1024 }, { width: 768, height: 512 }, colours));
  const facts = new Float32Array(memory, motion.facts(), 16);
  motion.begin(stage.scene, stage.width, stage.height, stage.figure, stage.rest, stage.ground, hand);
  const frames = [];
  for (let at = 0; at <= seconds; at += step) {
    const count = motion.frame(at);
    const corners = new Float32Array(memory, motion.corners(), facts[1] * 8);
    const order = new Uint16Array(memory, motion.order(), count);
    let finite = count > 0, top = Infinity;
    for (let i = 0; i < corners.length; i++) if (!Number.isFinite(corners[i])) finite = false;
    for (let i = 0; i < corners.length; i += 8) if (corners[i + 2] >= 0) top = Math.min(top, corners[i + 1]);
    for (let i = 0; i < count; i++) if (order[i] >= facts[1]) finite = false;
    const edge = at === 0 || at + step > seconds;
    frames.push({ finite: finite && facts.every(Number.isFinite), top, facts: Array.from(facts), corners: edge && corners.slice() });
  }
  return frames;
}

test('the engine in the app is the one built from motion-engine/galaxy.cpp', () => {
  const cpp = readFileSync(path.join(__dirname, '../../motion-engine/galaxy.cpp'));
  expect(source).toBe(createHash('sha256').update(cpp).digest('hex'));
});

test('all twelve signs have complete numbers', () => {
  expect(SIGNS).toHaveLength(12);
  for (const sign of SIGNS) {
    const numbers = traits(rigs[sign], { width: 1536, height: 1024 }, { width: 768, height: 512 }, colours);
    expect(numbers).toHaveLength(52);
    expect(numbers.every(Number.isFinite)).toBe(true);
  }
});

test.each(SIGNS)('%s runs its whole lap inside the stage, and the plane never crosses the face', async sign => {
  const frames = await play(sign, PICKER, 11.6);
  expect(frames.every(frame => frame.finite)).toBe(true);
  const least = (list, of) => Math.min(...list.map(of));
  expect(least(frames, ({ facts }) => Math.min(facts[13], PICKER.width - facts[13]))).toBeGreaterThan(.25 * PICKER.figure);
  // The face is a circle in the middle of the head.
  const face = PICKER.ground - .60 * PICKER.figure;
  expect(least(frames, ({ facts }) => Math.hypot(facts[10] - facts[13], facts[11] - face))).toBeGreaterThan(100 / CELL * PICKER.figure);
  // It really runs: to both sides, and it turns round.
  const places = frames.map(({ facts }) => facts[13]);
  expect(Math.max(...places) - Math.min(...places)).toBeGreaterThan(.35 * PICKER.width);
  expect(new Set(frames.map(({ facts }) => Math.sign(facts[12]))).size).toBeGreaterThan(1);
});

test('a foot on the ground stays on its spot while the body runs on', async () => {
  // Each foot is down for at least 28 % of a stride, so more than half of the time one of them stands still.
  const frames = await play('virgo', PICKER, 2.9, 1, 1 / 240);
  let steps = 0, still = 0;
  for (let i = 1; i < frames.length; i++) {
    const now = frames[i].facts, before = frames[i - 1].facts, body = Math.abs(now[13] - before[13]);
    if (!now[0] || !before[0] || body < .15) continue;
    steps++;
    if (Math.min(Math.abs(now[8] - before[8]), Math.abs(now[9] - before[9])) < .1 * body) still++;
  }
  expect(steps).toBeGreaterThan(200);
  expect(still / steps).toBeGreaterThan(.5);
});

test.each(SIGNS)('%s starts and ends on Home exactly as the still drawings stand there', async sign => {
  const frames = await play(sign, HOME, 5);
  const scale = HOME.figure / CELL, rig = rigs[sign];
  const left = HOME.rest - rig.feet * scale, top = HOME.ground - rig.floor * scale;
  for (const { facts, corners } of [frames[0], frames[frames.length - 1]]) {
    expect(facts[0]).toBe(0);
    // The drawing is the one part that is placed on the sheet of poses: compare its corners with the still picture.
    let seen = 0, off = 0;
    for (let i = 0; i < corners.length; i += 8) {
      if (corners[i + 2] < 0) continue;
      const x = (corners[i + 2] * 1536) % CELL, y = (corners[i + 3] * 1024) % CELL;
      if (x < 8 || y < 8 || x > CELL - 8 || y > CELL - 8) continue;
      off = Math.max(off, Math.abs(corners[i] - (left + x * scale)), Math.abs(corners[i + 1] - (top + y * scale)));
      seen++;
    }
    expect(seen).toBeGreaterThan(20);
    expect(off).toBeLessThan(1);
  }
  // The leap stays in the picture.
  expect(Math.min(...frames.map(frame => frame.top))).toBeGreaterThan(-14);
});

test('the same moment looks the same every time, also mirrored', async () => {
  const [one, two, mirrored] = await Promise.all([play('leo', HOME, 2), play('leo', HOME, 2), play('leo', { ...HOME, rest: HOME.width - HOME.rest }, 2, -1)]);
  expect(two).toEqual(one);
  const off = one.map(({ facts }, i) => [13, 10].map(n => Math.abs(mirrored[i].facts[n] - (HOME.width - facts[n]))));
  expect(Math.max(...off.flat())).toBeLessThan(.01);
});
