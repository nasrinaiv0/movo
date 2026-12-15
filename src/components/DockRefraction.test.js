import { lensGeometry, lensOffset, CLARITY, PILL_CLARITY, DROP_ZOOM } from './DockRefraction';

test('Clarity keeps the reference optics and renders at the display density', () => {
  expect(CLARITY).toMatchObject({ refraction: 120, dispersion: 63, highlight: 100, blur: 0 });
  expect(lensGeometry(362, 56, 3)).toMatchObject({ width: 1086, height: 168 });
  expect(lensGeometry(362, 56, 3).bend).toBeCloseTo(56 * 77.75 / 389 * 1.2);
  expect(lensGeometry(520, 56, 4)).toMatchObject({ width: 2080, height: 224 });
});

test('the moving page bends toward the capsule center only along its rim', () => {
  const lens = lensGeometry(362, 56, 3);
  expect(lensOffset(lens, 181, 28)).toEqual([0, 0]);
  expect(lensOffset(lens, 181, 19)).toEqual([0, 0]);
  const left = lensOffset(lens, 1, 28), right = lensOffset(lens, 361, 28);
  expect(left[0]).toBeGreaterThan(4);
  expect(left[0]).toBeCloseTo(-right[0]);
  expect(left[1]).toBe(0);
  expect(lensOffset(lens, 181, 1)[1]).toBeCloseTo(left[0]);
  expect(lensOffset(lens, 181, 5)[1]).toBeLessThan(left[0]);
  const corner = lensOffset(lens, 9, 9);
  expect(corner[0]).toBeCloseTo(corner[1]);
  expect(corner[1]).toBeGreaterThan(0);
});

test('the gliding highlight uses the same lens at 100% refraction', () => {
  expect(PILL_CLARITY).toMatchObject({ refraction: 100, dispersion: 63, highlight: 100, blur: 0 });
  const pill = lensGeometry(80, 46, 2, PILL_CLARITY.refraction);
  expect(pill).toMatchObject({ width: 160, height: 92 });
  expect(pill.bend).toBeCloseTo(46 * 77.75 / 389);
  expect(lensOffset(pill, 40, 23)).toEqual([0, 0]);
  expect(lensOffset(pill, 1, 23)[0]).toBeGreaterThan(2);
});

test('a rounded rectangle bends only along its rounded edge, and a capsule radius keeps the original lens', () => {
  const capsule = lensGeometry(362, 56, 3), same = lensGeometry(362, 56, 3, CLARITY.refraction, 28);
  expect(same).toEqual(capsule);
  expect(lensOffset(same, 1, 28)).toEqual(lensOffset(capsule, 1, 28));
  const card = lensGeometry(300, 140, 2, PILL_CLARITY.refraction, 24);
  expect(card.r).toBe(24);
  expect(card.bend).toBeCloseTo(24 * 155.5 / 389);
  expect(lensOffset(card, 150, 70)).toEqual([0, 0]);
  expect(lensOffset(card, 150, 1)[1]).toBeGreaterThan(1);
  expect(lensOffset(card, 150, 1)[0]).toBe(0);
  expect(lensOffset(card, 1, 70)[0]).toBeGreaterThan(1);
});

test('a large surface uses a coarser map so the one-off canvas stays bounded', () => {
  const big = lensGeometry(1000, 800, 3);
  expect(big.width * big.height).toBeLessThanOrEqual(600000 * 1.01);
  expect(lensGeometry(520, 56, 4)).toMatchObject({ width: 2080, height: 224 });
});

test('a moving drop magnifies gently across its face; still surfaces stay flat in the middle', () => {
  const flat = lensGeometry(80, 52, 2, PILL_CLARITY.refraction);
  const drop = lensGeometry(80, 52, 2, PILL_CLARITY.refraction, 26, DROP_ZOOM);
  expect(flat.zoom).toBe(0);
  expect(lensOffset(flat, 30, 26)).toEqual([0, 0]);
  // Left of centre samples toward the centre (a magnified view); the exact centre does not move.
  const [x, y] = lensOffset(drop, 30, 26);
  expect(x).toBeCloseTo(10 * DROP_ZOOM);
  expect(y).toBeCloseTo(0);
  expect(lensOffset(drop, 40, 26)).toEqual([0, 0]);
  // Outside the rounded corner nothing is sampled.
  expect(lensOffset(drop, 0.5, 0.5)).toEqual([0, 0]);
  expect(lensGeometry(80, 52, 2, 100, 26, 5).zoom).toBe(0.25);
});
