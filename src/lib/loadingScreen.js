import { configValue, DEFAULTS } from './appConfigRules';
import { sceneryForDay, seasonalOn } from './seasonalScenery';
import { activeSeason, seasonShapes } from './seasonalThemes';

/*
 * The launch (loading) screen the owner sets in Owner console → App experience (setting `loading_screen`,
 * lib/appConfigRules.js): name line, tagline, colours and the holiday decorations of the live holiday theme.
 *
 * The screen appears before MOVO's code has loaded, so the app keeps a ready-to-draw copy on the device
 * (SPLASH_SNAPSHOT) that public/splash.js applies at the next launch. The copy holds only the owner's public
 * settings and code-generated shapes, never anything about the person, and lists which decoration to show on each of
 * the next three weeks' days, so a holiday starts and ends on time even before the app refreshes its settings.
 */
export const SPLASH_SNAPSHOT = 'movo.splash.v1';
export const DEFAULT_TITLE = 'MOVO';
export const DEFAULT_TAGLINE = 'Money Organizer & Visual Outflow';
const SNAPSHOT_DAYS = 21;

// Background, name, tagline, and the three shades the MOVO mark fades to. Every pair meets WCAG AA for the text.
export const LOADING_PALETTES = {
  system: { name: 'Follows the device', colors: null },
  mint: { name: 'Mint', colors: { bg: '#e8f6ee', title: '#0d3b26', sub: '#3f5f4e', d: '#1d5c40', l: '#7fcfa3', m: '#3f9a6c' } },
  midnight: { name: 'Midnight', colors: { bg: '#0e1630', title: '#ffffff', sub: '#b3bddc', d: '#c9d3f5', l: '#ffffff', m: '#e3e8fb' } },
  sunrise: { name: 'Sunrise', colors: { bg: '#fff1e6', title: '#4a2412', sub: '#7a4a30', d: '#c9622c', l: '#f5a66b', m: '#e3804a' } },
  ocean: { name: 'Ocean', colors: { bg: '#e6f1fb', title: '#0b2f52', sub: '#41607f', d: '#1f5f9e', l: '#7fb4e6', m: '#3f86c9' } },
  rose: { name: 'Rose', colors: { bg: '#fdecef', title: '#4d1424', sub: '#7d3f4f', d: '#b83a5e', l: '#f19ab2', m: '#dc6a8a' } },
  gold: { name: 'Black and gold', colors: { bg: '#17140c', title: '#f6e3b0', sub: '#c9b585', d: '#d9b25a', l: '#f6e3b0', m: '#e8c97a' } },
};

/** CSS custom properties for a palette's colours (the index.html splash reads these). */
export function splashStyle(colors) {
  if (!colors) return undefined;
  return Object.fromEntries(Object.entries(colors).map(([k, v]) => [`--mv-splash-${k}`, v]));
}

const inDates = (s, today) => !(s.startsOn && today < s.startsOn) && !(s.endsOn && today > s.endsOn);

// A dated launch campaign has its own holiday checkbox. When Home is off,
// use the owner's selected calendar just for that campaign. Missing/invalid
// settings, an undated screen and a user's opt-out never enable decorations.
export function launchSeason(screen, rawTheme, today) {
  if (!screen.enabled || !screen.holiday || !inDates(screen, today)) return null;
  const theme = configValue('seasonal_theme', rawTheme);
  if (theme.mode !== 'off') return activeSeason(theme, today);
  if (rawTheme === DEFAULTS.seasonal_theme || theme === DEFAULTS.seasonal_theme || !screen.startsOn || !screen.endsOn) return null;
  return activeSeason({ ...theme, mode: 'auto' }, today);
}

/**
 * The loading screen for `today`, or null for MOVO's standard one: { title, tagline, palette, colors, season }.
 * `decor: false` (the person turned holiday decorations off) leaves out the holiday art.
 */
export function loadingScreenFor(config, today, { decor = true } = {}) {
  const s = configValue('loading_screen', config?.loading_screen);
  if (!s.enabled || !inDates(s, today)) return null;
  return {
    title: s.title || DEFAULT_TITLE,
    tagline: s.tagline || DEFAULT_TAGLINE,
    palette: s.palette,
    colors: LOADING_PALETTES[s.palette]?.colors || null,
    season: decor ? launchSeason(s, config?.seasonal_theme, today) : null,
  };
}

const shift = (key, days) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
};
const kebab = name => name.replace(/[A-Z]/g, c => `-${c.toLowerCase()}`);

/** The device copy for public/splash.js, or null when the owner's loading screen is off. */
export function splashSnapshot(config, today, { decor = true } = {}) {
  const s = configValue('loading_screen', config?.loading_screen);
  if (!s.enabled || !/^\d{4}-\d{2}-\d{2}$/.test(String(today || ''))) return null;
  const days = {}, art = {};
  if (decor && s.holiday) {
    for (let i = 0; i < SNAPSHOT_DAYS; i++) {
      const key = shift(today, i);
      const season = launchSeason(s, config?.seasonal_theme, key);
      if (!season) continue;
      days[key] = season.id;
      if (!art[season.id]) {
        try { art[season.id] = seasonShapes(season.id).map(([tag, attrs]) => [tag, Object.fromEntries(Object.entries(attrs).map(([k, v]) => [kebab(k), v]))]); }
        catch { delete days[key]; }
      }
    }
  }
  return {
    v: 1, title: s.title || DEFAULT_TITLE, tagline: s.tagline || DEFAULT_TAGLINE,
    colors: LOADING_PALETTES[s.palette]?.colors || null, from: s.startsOn, to: s.endsOn, days, decor: art,
  };
}

/** Calendar art is independent of a dated brand campaign. Save only public IDs
 * by day, never a location, financial data, a photo, or a caller-provided URL. */
export function launchCalendar(config, today, decor, prefs) {
  const snapshot = splashSnapshot(config, today, { decor });
  if (!prefs || !seasonalOn(prefs) || !/^\d{4}-\d{2}-\d{2}$/.test(today)) return snapshot;
  const scenes = {};
  for (let i = 0; i < SNAPSHOT_DAYS; i++) {
    const day = shift(today, i);
    const screen = loadingScreenFor(config, day, { decor });
    const festival = screen ? screen.season : decor && activeSeason(config?.seasonal_theme, day);
    scenes[day] = sceneryForDay(prefs, day, festival || null);
  }
  return { ...(snapshot || { v: 1 }), scenes };
}

/** Saves (or, when the owner's loading screen is off, removes) the device copy. Never throws. */
export function saveSplashSnapshot(snapshot, storage = globalThis.localStorage) {
  try {
    if (!snapshot) { storage?.removeItem(SPLASH_SNAPSHOT); return; }
    const next = JSON.stringify(snapshot);
    if (storage?.getItem(SPLASH_SNAPSHOT) !== next) storage?.setItem(SPLASH_SNAPSHOT, next);
  } catch { /* storage full or blocked: the standard screen shows */ }
}
