import { PLUSH_BONNETS, GUARDIAN_BONNETS, christmasBonnetsEnabled, bonnetTransform, classicBonnetMarkup } from './christmasBonnet';
import { ZODIAC } from './homeHero';

test('owner switch defaults off and user holiday opt-out wins', () => {
  expect(christmasBonnetsEnabled(undefined, true)).toBe(false);
  expect(christmasBonnetsEnabled({ christmasBonnets: 'true' }, true)).toBe(false);
  expect(christmasBonnetsEnabled({ christmasBonnets: true }, false)).toBe(false);
  expect(christmasBonnetsEnabled({ christmasBonnets: true }, true)).toBe(true);
  expect(christmasBonnetsEnabled({ christmasBonnets: false }, true)).toBe(false);
});
test('all signs have fitted hats, with two on Gemini and plush Pisces', () => {
  expect(Object.keys(PLUSH_BONNETS)).toEqual(ZODIAC.map(s => s.id));
  expect(Object.keys(GUARDIAN_BONNETS)).toEqual(ZODIAC.filter(s => s.id !== 'aries').map(s => s.id));
  expect(PLUSH_BONNETS.gemini).toHaveLength(2);
  expect(PLUSH_BONNETS.pisces).toHaveLength(2);
  expect(GUARDIAN_BONNETS.gemini).toHaveLength(2);
  for (const p of Object.values(PLUSH_BONNETS).flat()) expect(bonnetTransform(p)).not.toMatch(/NaN|Infinity/);
  expect(classicBonnetMarkup()).toContain('data-christmas-bonnet="true"');
});

test('fitted hats stay inside their source viewBox, including rotated brim and pom-pom', () => {
  for (const [map, size] of [[PLUSH_BONNETS, 320], [GUARDIAN_BONNETS, 128]]) {
    for (const [x,y,w,tilt] of Object.values(map).flat()) {
      const a = tilt * Math.PI / 180;
      for (const i of [-50,65]) for (const j of [-62,17]) {
        const px = x + w/100 * (i*Math.cos(a)-j*Math.sin(a));
        const py = y + w/100 * (i*Math.sin(a)+j*Math.cos(a));
        expect(px).toBeGreaterThanOrEqual(0); expect(px).toBeLessThanOrEqual(size);
        expect(py).toBeGreaterThanOrEqual(0); expect(py).toBeLessThanOrEqual(size);
      }
    }
  }
});
