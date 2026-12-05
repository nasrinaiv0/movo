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
