import { renderToStaticMarkup } from 'react-dom/server';
import { lensGeometry, lensOffset, writeLensPixels, CLARITY, PILL_CLARITY, DROP_ZOOM, LensFilter } from './DockRefraction';

test('the Android material keeps full displacement at both edges and feathers in the frost toward the centre', () => {
  const lens = lensGeometry(360, 56, 1, 100);
  const base = new Uint8ClampedArray(lens.width * lens.height * 4), frosted = base.slice();
  expect(writeLensPixels({ ...lens, frosted: true }, frosted)).toEqual(writeLensPixels(lens, base));
  const at = (x, y) => (y * lens.width + x) * 4;
  const mask = (x, y) => frosted[at(x, y) + 2];
  expect(mask(180, 0)).toBe(0);
  expect(mask(180, 7)).toBeGreaterThan(0);
  expect(mask(180, 7)).toBeLessThan(255);
  expect(mask(180, 28)).toBe(255);
  expect(mask(180, 55)).toBe(0);
  expect(mask(7, 28)).toBe(mask(352, 28));
  for (const x of [0, 1, 7, 28, 179, 358, 359]) {
    const i = at(x, 28);
    expect(frosted.slice(i, i + 2)).toEqual(base.slice(i, i + 2));
  }
});

test('the mobile filter bends once, without colour separation or a second capture', () => {
  const html = renderToStaticMarkup(<LensFilter id="test" map={{ width: 360, height: 56, scale: 21, url: 'shape' }} frost={8} />);
  expect(html.match(/<feDisplacementMap /g)).toHaveLength(1);
  expect(html.match(/<feImage /g)).toHaveLength(1);
  expect(html).toContain('stdDeviation="8"');
  expect(html).not.toContain('mode="screen"');
});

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

test.each([[362, 56, CLARITY], [70, 46, PILL_CLARITY], [132, 44, PILL_CLARITY]])(
  'the %i×%i lens bends the page beyond the first few edge pixels without moving the centre',
  (width, height, optics) => {
    const lens = lensGeometry(width, height, 3, optics.refraction);
    // A quarter-radius inside the glass, keep enough movement to see through the page frost.
    const depth = height / 8;
    const [, top] = lensOffset(lens, width / 2, depth);
    expect(top).toBeGreaterThan(lens.bend / 4);
    expect(lensOffset(lens, width / 2, height - depth)[1]).toBeCloseTo(-top);
    expect(lensOffset(lens, depth, height / 2)[0]).toBeCloseTo(top);
    expect(lensOffset(lens, width / 2, height / 2)).toEqual([0, 0]);
  }
);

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

test.each([[73, 43, 1], [70, 46, 2]])('the %i×%i map has mirrored offsets and an opaque, stationary centre', (w, h, density) => {
  const lens = lensGeometry(w, h, density, 100, h / 2, DROP_ZOOM);
  const bytes = new Uint8ClampedArray(lens.width * lens.height * 4);
  const scale = writeLensPixels(lens, bytes);
  const pixel = (x, y) => {
    const start = (y * lens.width + x) * 4;
    return [...bytes.slice(start, start + 4)];
  };
  const x = Math.floor(lens.width / 2), y = Math.floor(lens.height / 2);
  expect(pixel(0, 0)).toEqual([128, 128, 0, 255]);
  expect(pixel(x, y)[3]).toBe(255);
  expect(Math.abs(pixel(x, y)[0] - 127.5)).toBeLessThan(1);
  expect(Math.abs(pixel(x, y)[1] - 127.5)).toBeLessThan(1);
  expect(pixel(0, y)[0]).toBeGreaterThan(200);
  expect(pixel(lens.width - 1, y)[0]).toBe(255 - pixel(0, y)[0]);
  expect(pixel(x, 0)[1]).toBeGreaterThan(200);
  expect(pixel(x, lens.height - 1)[1]).toBe(255 - pixel(x, 0)[1]);
  expect(scale).toBeGreaterThan(2 * lens.bend);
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

test('a moving chip bends its shoulders without folding the label into itself', () => {
  const drop = lensGeometry(96, 44, 2, PILL_CLARITY.refraction, 22, DROP_ZOOM);
  const chip = { ...drop, label: true };
  expect(Math.abs(lensOffset(chip, 1, 22)[0])).toBeLessThan(1);
  expect(Math.abs(lensOffset(chip, 1, 17)[0])).toBeLessThan(2);
  expect(lensOffset(chip, 48, 1)[1]).toBeCloseTo(lensOffset(drop, 48, 1)[1]);
});
