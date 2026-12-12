import { DEFAULTS, SEASON_IDS, configValue } from './appConfigRules';

/*
 * Holiday themes (owner, 2026-12-04). The owner picks them in the owner console (App experience → Holiday theme):
 *   off    no decorations,
 *   auto   the holiday calendar below decides (only the holidays the owner ticked),
 *   theme  one chosen theme, optionally between two dates (empty dates: until the owner changes it).
 * A theme adds original decorations generated in code (no image files, no third-party art) and a greeting on the
 * Home header. People can turn holiday themes off in Settings → Appearance (pref `seasonalDecor`).
 *
 * Lunar New Year, Eid al-Fitr and Diwali move every year; their dates below are the commonly published ones and
 * can differ by a day locally (Eid follows the moon sighting). The owner can always set exact dates by hand.
 */
export const SEASONS = {
  christmas: { name: 'Christmas', greeting: 'Merry Christmas', motif: 'snow', colors: ['#9cc3ea', '#d7263d', '#1f7a4d'] },
  new_year: { name: 'New Year', greeting: 'Happy New Year', motif: 'fireworks', colors: ['#f5b83d', '#ff8f3c', '#f2c94c'] },
  lunar_new_year: { name: 'Lunar New Year', greeting: 'Happy Lunar New Year', motif: 'lanterns', colors: ['#e03a3a', '#ffcc4d', '#b3202a'] },
  valentines: { name: "Valentine's Day", greeting: "Happy Valentine's Day", motif: 'hearts', colors: ['#ff6b9a', '#ffc2d4', '#e63973'] },
  eid: { name: 'Eid al-Fitr', greeting: 'Eid Mubarak', motif: 'crescent', colors: ['#ecc35c', '#5fc4a3', '#f0d27a'] },
  halloween: { name: 'Halloween', greeting: 'Happy Halloween', motif: 'pumpkins', colors: ['#ff8a1f', '#a26bff', '#ffd08a'] },
  diwali: { name: 'Diwali', greeting: 'Happy Diwali', motif: 'diyas', colors: ['#ffb238', '#ff6f3c', '#f6c453'] },
};

// Fixed-date holidays: [first month, first day, last month, last day]. New Year wraps past 31 December.
const FIXED = {
  christmas: [12, 1, 12, 26],
  new_year: [12, 27, 1, 7],
  valentines: [2, 7, 2, 14],
  halloween: [10, 24, 10, 31],
};
// Moving holidays: the main day per year and the days shown before and after it.
const MOVING = {
  lunar_new_year: { before: 3, after: 7, days: { 2026: '02-17', 2027: '02-06', 2028: '01-26', 2029: '02-13', 2030: '02-03', 2031: '01-23' } },
  eid: { before: 1, after: 3, days: { 2026: '03-20', 2027: '03-10', 2028: '02-27', 2029: '02-15', 2030: '02-05', 2031: '01-25' } },
  diwali: { before: 2, after: 2, days: { 2026: '11-08', 2027: '10-29', 2028: '10-17', 2029: '11-05', 2030: '10-26', 2031: '11-14' } },
};
// When two holidays overlap, the one listed first wins (Eid and Lunar New Year can both fall in early February).
const PRIORITY = ['eid', 'lunar_new_year', 'diwali', 'valentines', 'halloween', 'new_year', 'christmas'];

const shift = (key, days) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
};
const md = (m, d) => `${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

/** Whether the holiday's calendar window contains `today` (yyyy-mm-dd). */
export function inHolidayWindow(id, today) {
  const year = Number(today.slice(0, 4));
  if (FIXED[id]) {
    const [m1, d1, m2, d2] = FIXED[id];
    const day = today.slice(5);
    const from = md(m1, d1), to = md(m2, d2);
    return from <= to ? day >= from && day <= to : day >= from || day <= to;
  }
  const moving = MOVING[id];
  if (!moving) return false;
  return [year - 1, year, year + 1].some(y => {
    const main = moving.days[y];
    if (!main) return false;
    const key = `${y}-${main}`;
    return today >= shift(key, -moving.before) && today <= shift(key, moving.after);
  });
}

/** The holiday the calendar shows on `today`, among `holidays`, or ''. */
export function calendarHoliday(today, holidays = SEASON_IDS) {
  return PRIORITY.find(id => holidays.includes(id) && inHolidayWindow(id, today)) || '';
}

/** The season to show for an owner setting (any shape) on `today`: { id, ...SEASONS[id] } or null. */
export function activeSeason(rawConfig, today) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(today || ''))) return null;
  const config = configValue('seasonal_theme', rawConfig ?? DEFAULTS.seasonal_theme);
  if (config.mode === 'off') return null;
  if (config.startsOn && today < config.startsOn) return null;
  if (config.endsOn && today > config.endsOn) return null;
  const id = config.mode === 'theme' ? config.theme : calendarHoliday(today, config.holidays);
  return id ? { id, ...SEASONS[id] } : null;
}

/** The next calendar window of each holiday from `today`, for the owner console's calendar preview. */
export function upcomingHolidays(today, holidays = SEASON_IDS) {
  return holidays.map(id => {
    for (let i = 0; i < 400; i++) {
      const key = shift(today, i);
      if (inHolidayWindow(id, key)) {
        let end = key;
        while (inHolidayWindow(id, shift(end, 1)) && end < shift(key, 40)) end = shift(end, 1);
        let start = key;
        if (i === 0) while (inHolidayWindow(id, shift(start, -1)) && start > shift(key, -40)) start = shift(start, -1);
        return { id, name: SEASONS[id].name, start, end, now: i === 0 };
      }
    }
    return { id, name: SEASONS[id].name, start: '', end: '', now: false };
  }).sort((a, b) => (a.start || '9999').localeCompare(b.start || '9999'));
}

/* ------------------------------------------------------------------ decorations ------------------------------------ */

// A small seeded random generator so each theme always draws the same picture (no flicker between renders).
function seeded(seed) {
  let s = 0;
  for (const ch of seed) s = (s * 31 + ch.charCodeAt(0)) >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const r1 = n => Math.round(n * 10) / 10;

/*
 * The decoration in a 400 × 100 box (the Home header strip). Shapes stay near the edges and the top so the greeting,
 * mascot and buttons remain readable. Each shape carries its depth: `far` (small sparkles and flakes that drift
 * slowly), `mid` (floating pieces) or `near` (the main objects), and hanging objects carry the point they swing
 * from. components/SeasonalDecor.js turns that into the 2.5D scene; seasonShapes keeps the flat list the launch
 * screen stores (public/splash.js accepts only plain shapes and attributes).
 */
export function seasonScene(id) {
  const season = SEASONS[id];
  if (!season) return [];
  const rand = seeded(id);
  const [c1, c2, c3] = season.colors;
  const items = [];
  let layer = 'near';
  let swing = null;
  const shapes = { push: ([tag, attrs]) => items.push({ tag, attrs, layer, swing }) };
  const at = (nextLayer, nextSwing = null) => { layer = nextLayer; swing = nextSwing; };
  /*
   * Free areas of the header (viewBox units, right-aligned): the gap between the greeting and the buttons, the corner
   * under the buttons and a thin band along the top. Nothing is drawn behind the search / bell / settings buttons.
   */
  const spot = () => {
    const pick = rand();
    if (pick < 0.42) return { x: 214 + rand() * 58, y: 6 + rand() * 82 };
    if (pick < 0.86) return { x: 288 + rand() * 106, y: 64 + rand() * 20 };
    return { x: 12 + rand() * 190, y: 2 + rand() * 8 };
  };
  const sparkle = (x, y, k, color) => shapes.push(['path', { d: `M${r1(x)} ${r1(y - k)}L${r1(x + k * 0.28)} ${r1(y - k * 0.28)}L${r1(x + k)} ${r1(y)}L${r1(x + k * 0.28)} ${r1(y + k * 0.28)}L${r1(x)} ${r1(y + k)}L${r1(x - k * 0.28)} ${r1(y + k * 0.28)}L${r1(x - k)} ${r1(y)}L${r1(x - k * 0.28)} ${r1(y - k * 0.28)}Z`, fill: color, opacity: 0.85 }]);
  switch (season.motif) {
    case 'snow':
      at('far');
      for (let i = 0; i < 14; i++) {
        const { x, y } = spot();
        const size = 2.5 + rand() * 4;
        if (i % 3 === 0) {
          const arms = [0, 60, 120].map(a => {
            const rad = (a * Math.PI) / 180, dx = Math.cos(rad) * size, dy = Math.sin(rad) * size;
            return `M${r1(x - dx)} ${r1(y - dy)}L${r1(x + dx)} ${r1(y + dy)}`;
          }).join('');
          shapes.push(['path', { d: arms, stroke: c1, strokeWidth: 1.3, strokeLinecap: 'round', fill: 'none', opacity: 0.9 }]);
        } else shapes.push(['circle', { cx: r1(x), cy: r1(y), r: r1(size * 0.42), fill: c1, opacity: 0.75 }]);
      }
      // Two ornaments hanging in the gap, a third resting in the corner.
      [[228, 16, c2], [256, 30, c3]].forEach(([x, len, color]) => {
        at('near', [x, 0]);
        shapes.push(['path', { d: `M${x} 0V${len}`, stroke: c3, strokeWidth: 1, opacity: 0.5 }]);
        shapes.push(['rect', { x: x - 3, y: len - 1, width: 6, height: 4, rx: 1, fill: '#e2b24f' }]);
        shapes.push(['circle', { cx: x, cy: len + 9, r: 9, fill: color, opacity: 0.92 }]);
        shapes.push(['circle', { cx: x - 3, cy: len + 6, r: 2.2, fill: '#fff', opacity: 0.55 }]);
      });
      at('near');
      shapes.push(['circle', { cx: 372, cy: 76, r: 7, fill: c2, opacity: 0.85 }]);
      shapes.push(['circle', { cx: 389, cy: 80, r: 5, fill: c3, opacity: 0.85 }]);
      break;
    case 'fireworks':
      at('mid');
      [[242, 30, 20, c1], [340, 74, 10, c2], [384, 70, 8, c3]].forEach(([x, y, size, color]) => {
        const rays = Array.from({ length: 12 }, (_, k) => {
          const a = (k / 12) * Math.PI * 2;
          return `M${r1(x + Math.cos(a) * size * 0.35)} ${r1(y + Math.sin(a) * size * 0.35)}L${r1(x + Math.cos(a) * size)} ${r1(y + Math.sin(a) * size)}`;
        }).join('');
        shapes.push(['path', { d: rays, stroke: color, strokeWidth: 1.6, strokeLinecap: 'round', fill: 'none', opacity: 0.9 }]);
        shapes.push(['circle', { cx: x, cy: y, r: 2, fill: color }]);
      });
      at('far');
      for (let i = 0; i < 9; i++) { const { x, y } = spot(); sparkle(x, y, 2 + rand() * 2.5, i % 2 ? c1 : c3); }
      break;
    case 'lanterns':
      [[230, 4, 13, c1], [259, 16, 11, c3]].forEach(([x, len, w, color]) => {
        at('near', [x, 0]);
        shapes.push(['path', { d: `M${x} 0V${len}`, stroke: c2, strokeWidth: 1, opacity: 0.75 }]);
        shapes.push(['rect', { x: x - 5, y: len, width: 10, height: 3.5, rx: 1.5, fill: c2 }]);
        shapes.push(['ellipse', { cx: x, cy: len + 15, rx: w, ry: 12, fill: color }]);
        shapes.push(['path', { d: `M${x - 5} ${len + 5}Q${x - 9} ${len + 15} ${x - 5} ${len + 25}M${x + 5} ${len + 5}Q${x + 9} ${len + 15} ${x + 5} ${len + 25}`, stroke: c2, strokeWidth: 1, fill: 'none', opacity: 0.6 }]);
        shapes.push(['rect', { x: x - 5, y: len + 26, width: 10, height: 3.5, rx: 1.5, fill: c2 }]);
        shapes.push(['path', { d: `M${x} ${len + 30}V${len + 40}`, stroke: c2, strokeWidth: 2, strokeLinecap: 'round' }]);
      });
      // A small coin pair in the corner.
      at('near');
      [[360, 76], [378, 80]].forEach(([x, y]) => {
        shapes.push(['circle', { cx: x, cy: y, r: 7, fill: c2, opacity: 0.9 }]);
        shapes.push(['rect', { x: x - 2, y: y - 2, width: 4, height: 4, fill: c1, opacity: 0.8 }]);
      });
      at('far');
      for (let i = 0; i < 7; i++) { const { x, y } = spot(); sparkle(x, y, 2 + rand() * 2.2, c2); }
      break;
    case 'hearts':
      for (let i = 0; i < 11; i++) {
        const { x, y } = spot();
        const size = 3.5 + rand() * 5.5;
        at(size < 6 ? 'far' : 'mid');
        shapes.push(['path', { d: `M${r1(x)} ${r1(y + size * 0.9)}C${r1(x - size * 1.4)} ${r1(y)} ${r1(x - size * 0.7)} ${r1(y - size)} ${r1(x)} ${r1(y - size * 0.35)}C${r1(x + size * 0.7)} ${r1(y - size)} ${r1(x + size * 1.4)} ${r1(y)} ${r1(x)} ${r1(y + size * 0.9)}Z`, fill: [c1, c2, c3][i % 3], opacity: 0.8 }]);
      }
      break;
    case 'crescent':
      at('mid');
      shapes.push(['path', { d: 'M246 8A24 24 0 1 0 270 48A19 19 0 1 1 246 8Z', fill: c1, opacity: 0.95 }]);
      at('far');
      for (let i = 0; i < 9; i++) { const { x, y } = spot(); sparkle(x, y, 2.2 + rand() * 3, i % 3 ? c3 : c2); }
      at('near', [348, 54]);
      // A standing lantern (fanous) in the corner.
      shapes.push(['path', { d: 'M344 60L352 60L356 66L352 84H344L340 66Z', fill: c2, opacity: 0.85 }]);
      shapes.push(['path', { d: 'M348 60L340 66L348 84L356 66Z', fill: c3, opacity: 0.5 }]);
      shapes.push(['path', { d: 'M345 60Q348 54 351 60', stroke: c1, strokeWidth: 1.4, fill: 'none' }]);
      break;
    case 'pumpkins':
      at('near');
      [[314, 76, 10], [342, 80, 8], [374, 74, 12]].forEach(([x, y, size]) => {
        shapes.push(['ellipse', { cx: x - size * 0.45, cy: y, rx: size * 0.6, ry: size * 0.75, fill: c1, opacity: 0.9 }]);
        shapes.push(['ellipse', { cx: x + size * 0.45, cy: y, rx: size * 0.6, ry: size * 0.75, fill: c1, opacity: 0.9 }]);
        shapes.push(['ellipse', { cx: x, cy: y, rx: size * 0.55, ry: size * 0.8, fill: c3, opacity: 0.85 }]);
        shapes.push(['path', { d: `M${x} ${y - size * 0.75}q1 -5 4 -6`, stroke: '#5b8c3a', strokeWidth: 2, strokeLinecap: 'round', fill: 'none' }]);
      });
      at('mid');
      [[238, 20], [262, 46]].forEach(([x, y]) => {
        shapes.push(['path', { d: `M${x - 12} ${y}q4 -6 8 -1q2 -4 4 0q2 -4 4 0q4 -5 8 1q-6 0 -8 5q-2 -3 -4 0q-2 -5 -8 -5Z`, fill: c2, opacity: 0.85 }]);
      });
      at('far');
      for (let i = 0; i < 6; i++) { const { x, y } = spot(); sparkle(x, y, 2 + rand() * 2, c3); }
      break;
    case 'diyas':
      at('near');
      [[316, 80], [346, 84], [378, 78]].forEach(([x, y]) => {
        shapes.push(['circle', { cx: x, cy: y - 7, r: 11, fill: c3, opacity: 0.2 }]);
        shapes.push(['path', { d: `M${x - 11} ${y}Q${x} ${y + 11} ${x + 11} ${y}Z`, fill: c2, opacity: 0.95 }]);
        shapes.push(['path', { d: `M${x} ${y - 14}C${x + 5} ${y - 7} ${x + 3.5} ${y - 2} ${x} ${y - 1}C${x - 3.5} ${y - 2} ${x - 5} ${y - 7} ${x} ${y - 14}Z`, fill: c1 }]);
      });
      at('far');
      for (let i = 0; i < 10; i++) { const { x, y } = spot(); sparkle(x, y, 2 + rand() * 2.6, i % 2 ? c1 : c3); }
      break;
    default:
  }
  return items;
}

/** The flat [tag, attributes] list (launch screen, thumbnails): the same picture without depth or motion. */
export function seasonShapes(id) {
  return seasonScene(id).map(({ tag, attrs }) => [tag, attrs]);
}

/** An explicit setting wins. Otherwise the winter pictures and scheduled holiday art supply the default. */
export function snowEnabled(config, seasonalDecor, fallingSnow, winter = false) {
  if (typeof fallingSnow === 'boolean') return fallingSnow;
  return winter || (config?.snow === true && seasonalDecor !== false);
}
