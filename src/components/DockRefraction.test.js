import { lensGeometry, lensOffset, CLARITY, PILL_CLARITY } from './DockRefraction';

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
