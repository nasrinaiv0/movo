import { SEASON_IDS } from './appConfigRules';
import { SEASONS, activeSeason, calendarHoliday, inHolidayWindow, seasonScene, seasonShapes, snowEnabled, upcomingHolidays } from './seasonalThemes';

const auto = (holidays = SEASON_IDS) => ({ mode: 'auto', theme: 'christmas', startsOn: '', endsOn: '', holidays });

test('the holiday calendar covers fixed and moving holidays, including New Year across the year end', () => {
  expect(calendarHoliday('2026-12-03')).toBe('christmas');
  expect(calendarHoliday('2026-12-26')).toBe('christmas');
  expect(calendarHoliday('2026-12-27')).toBe('new_year');
  expect(calendarHoliday('2027-01-07')).toBe('new_year');
  expect(calendarHoliday('2027-01-08')).toBe('');
  expect(calendarHoliday('2027-02-03')).toBe('lunar_new_year'); // 3 days before 6 Feb 2027
  expect(calendarHoliday('2027-02-14')).toBe('valentines');
  expect(calendarHoliday('2026-03-21')).toBe('eid');
  expect(calendarHoliday('2026-10-31')).toBe('halloween');
  expect(calendarHoliday('2026-11-09')).toBe('diwali');
  expect(calendarHoliday('2026-07-15')).toBe('');
  // Eid (5 Feb 2030) and Lunar New Year (3 Feb 2030) overlap: Eid's shorter window wins while it lasts.
  expect(calendarHoliday('2030-02-05')).toBe('eid');
  expect(calendarHoliday('2030-02-10')).toBe('lunar_new_year');
  expect(inHolidayWindow('lunar_new_year', '2035-02-08')).toBe(false); // no published date listed: never guessed
});

test('the owner decides: off, the calendar (ticked holidays only), or one theme between optional dates', () => {
  expect(activeSeason(null, '2026-12-03')).toBeNull(); // default is off
  expect(activeSeason({ ...auto(), mode: 'off' }, '2026-12-03')).toBeNull();
  expect(activeSeason(auto(), '2026-12-03')).toMatchObject({ id: 'christmas', greeting: 'Merry Christmas' });
  expect(activeSeason(auto(['new_year']), '2026-12-03')).toBeNull();
  const theme = { mode: 'theme', theme: 'christmas', startsOn: '2026-09-01', endsOn: '2026-12-26', holidays: [] }; // "ber months"
  expect(activeSeason(theme, '2026-09-01')?.id).toBe('christmas');
  expect(activeSeason(theme, '2026-08-31')).toBeNull();
  expect(activeSeason(theme, '2026-12-27')).toBeNull();
  expect(activeSeason({ mode: 'theme', theme: 'not-a-theme' }, '2026-12-03')).toBeNull();
  expect(activeSeason(auto(), 'garbage')).toBeNull();
});

test('every theme draws original vector decorations, the same way every time', () => {
  for (const id of SEASON_IDS) {
    const shapes = seasonShapes(id);
    expect(shapes.length).toBeGreaterThan(5);
    expect(seasonShapes(id)).toEqual(shapes);
    for (const [tag, attrs] of shapes) {
      expect(['path', 'circle', 'ellipse', 'rect']).toContain(tag);
      expect(JSON.stringify(attrs)).not.toMatch(/href|url\(|NaN|Infinity/);
    }
    expect(SEASONS[id].greeting).toBeTruthy();
  }
  expect(seasonShapes('unknown')).toEqual([]);
});

test('upcoming holidays list each window once, soonest first, marking the current one', () => {
  const list = upcomingHolidays('2026-12-03');
  expect(list[0]).toMatchObject({ id: 'christmas', start: '2026-12-01', end: '2026-12-26', now: true });
  expect(list.find(h => h.id === 'new_year')).toMatchObject({ start: '2026-12-27', end: '2027-01-07', now: false });
  expect(list.find(h => h.id === 'lunar_new_year')).toMatchObject({ start: '2027-02-03', end: '2027-02-13' });
  expect(list.map(h => h.start)).toEqual([...list.map(h => h.start)].sort());
});

test('every theme has a layered 2.5D scene that flattens to the launch-screen shapes', () => {
  for (const id of SEASON_IDS) {
    const scene = seasonScene(id);
    expect(scene.map(({ tag, attrs }) => [tag, attrs])).toEqual(seasonShapes(id));
    for (const item of scene) {
      expect(['far', 'mid', 'near']).toContain(item.layer);
      if (item.swing) expect(item.swing).toEqual([expect.any(Number), expect.any(Number)]);
    }
    expect(new Set(scene.map(item => item.layer)).size).toBeGreaterThan(1);
  }
  // Hanging ornaments and lanterns swing from their strings.
  expect(seasonScene('christmas').some(item => item.swing)).toBe(true);
  expect(seasonScene('lunar_new_year').some(item => item.swing)).toBe(true);
});

test('snow follows the owner switch, and the person can still turn holiday themes off', () => {
  expect(snowEnabled({ snow: true }, undefined)).toBe(true);
  expect(snowEnabled({ snow: true }, false)).toBe(false);
  expect(snowEnabled({}, true)).toBe(false);
  expect(snowEnabled(null, true)).toBe(false);
});

test('winter scenery defaults to snow and an explicit personal switch takes priority', () => {
  expect(snowEnabled(null, true, undefined, true)).toBe(true);
  expect(snowEnabled({ snow: true }, true, false, true)).toBe(false);
  expect(snowEnabled(null, false, true)).toBe(true);
  expect(snowEnabled({ snow: true }, false, undefined, false)).toBe(false);
});
