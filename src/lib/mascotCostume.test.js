import { validateConfig, DEFAULTS, SEASON_IDS } from './appConfigRules';
import { activeSeason } from './seasonalThemes';
import { activeMascotCostume, classicBonnetMarkup, costumeArt } from './christmasBonnet';

const calendar = { ...DEFAULTS.seasonal_theme, mode: 'auto', mascotCostumes: [...SEASON_IDS], snow: true };
const costumeOn = (value, day, optIn = true) => activeMascotCostume(value, activeSeason(value, day), optIn);

test('only local costume IDs survive public config validation, in a stable order', () => {
  const check = mascotCostumes => validateConfig('seasonal_theme', { ...calendar, mascotCostumes });
  expect(check(undefined).value).not.toHaveProperty('mascotCostumes');
  expect(check([]).value.mascotCostumes).toEqual([]);
  expect(check([...SEASON_IDS].reverse()).value).toEqual(calendar);
  for (const invalid of [true, {}, null, 'eid', ['eid', 'eid'], [null], [1], ['__proto__'], ['constructor'], ['<svg>'], ['https://example.org']]) {
    expect(check(invalid)).toEqual({ ok: false, error: 'invalid_season' });
  }
});

test('respects calendar priority, exact dates, holiday exclusions and personal opt-out', () => {
  expect(costumeOn(calendar, '2026-12-26')).toBe('christmas');
  expect(costumeOn(calendar, '2026-12-27')).toBe('new_year');
  expect(costumeOn(calendar, '2027-02-09')).toBe('lunar_new_year');
  expect(costumeOn({ ...calendar, holidays: ['valentines'] }, '2027-02-09')).toBe('valentines');
  expect(costumeOn({ ...calendar, mascotCostumes: ['valentines'] }, '2027-02-09')).toBe(false);
  expect(costumeOn(calendar, '2027-08-30')).toBe(false);
  expect(costumeOn({ ...calendar, mode: 'off' }, '2027-01-03')).toBe(false);
  const exact = { ...calendar, mode: 'theme', theme: 'diwali', startsOn: '2026-11-07', endsOn: '2026-11-09' };
  expect(costumeOn(exact, '2026-11-06')).toBe(false);
  expect(costumeOn(exact, '2026-11-07')).toBe('diwali');
  expect(costumeOn(exact, '2026-11-09')).toBe('diwali');
  expect(costumeOn(exact, '2026-11-10')).toBe(false);
  expect(costumeOn(exact, '2026-11-07', false)).toBe(false);
});

test('legacy always-on Christmas remains independent and a selected active costume takes precedence', () => {
  const legacy = { ...DEFAULTS.seasonal_theme, christmasBonnets: true };
  expect(costumeOn(legacy, '2026-05-01')).toBe('christmas');
  expect(costumeOn(legacy, '2026-12-21', false)).toBe(false);
  expect(costumeOn({ ...calendar, christmasBonnets: true }, '2027-01-01')).toBe('new_year');
  expect(costumeOn({ ...calendar, christmasBonnets: true }, '2027-01-01', false)).toBe(false);
});

test('SVG uses only built-in geometry and cannot interpolate an arbitrary config string', () => {
  expect(new Set(SEASON_IDS.map(id => JSON.stringify(costumeArt(id)))).size).toBe(7);
  for (const id of SEASON_IDS) {
    const markup = classicBonnetMarkup(id);
    expect(markup).toContain('data-mascot-costume="' + id + '"');
    expect(markup).not.toMatch(/script|href|foreignObject|onload|url\(/i);
    for (const [tag, attr] of costumeArt(id)) {
      expect(['path', 'circle', 'ellipse']).toContain(tag);
      for (const key of Object.keys(attr)) expect(key).toMatch(/^(d|fill|stroke|strokeWidth|strokeLinecap|strokeLinejoin|cx|cy|rx|ry|r|opacity)$/);
    }
  }
  for (const input of [false, null, 'toString', '__proto__', ['eid'], '"><image href="x">']) {
    expect(classicBonnetMarkup(input)).toBe('');
  }
});
