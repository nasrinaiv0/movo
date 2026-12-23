'use strict';
/*
 * Owner-managed app settings (Owner console → App experience and Settings, 2026-12-04).
 *
 * The owner changes these without a release; they are stored in public.movo_app_config. The same rules run in the
 * owner API (before a value is saved) and in the app (after a value is loaded), so a missing or malformed row can
 * never break MOVO: anything unreadable falls back to DEFAULTS.
 *
 *   seasonal_theme  public  Holiday artwork and mascot accessories (lib/seasonalThemes.js).
 *   announcement    public  One message in the middle of the screen and in Notifications, exactly as the owner wrote it.
 *   review_prompt   public  When the phone apps may ask for a store rating (lib/reviewPrompt.js), inside the stores'
 *                           own limits (Apple allows at most 3 requests a year).
 *   loading_screen  public  The launch (loading) screen: its name line, tagline, colours and holiday decorations, applied
 *                           from the device copy at the next launch (public/splash.js, lib/loadingScreen.js).
 *   owner_dashboard owner   Which Overview cards the owner console shows, their order, refresh and landing page.
 *
 * This file is CommonJS so the serverless API can require it; the app imports it through webpack's interop.
 */
const PUBLIC_KEYS = ['seasonal_theme', 'announcement', 'review_prompt', 'loading_screen'];
const OWNER_KEYS = ['owner_dashboard'];
const CONFIG_KEYS = [...PUBLIC_KEYS, ...OWNER_KEYS];
const SEASON_IDS = ['christmas', 'new_year', 'lunar_new_year', 'valentines', 'eid', 'halloween', 'diwali'];
const SEASON_MODES = ['off', 'auto', 'theme'];
const LOADING_PALETTES = ['system', 'mint', 'midnight', 'sunrise', 'ocean', 'rose', 'gold'];
const ANNOUNCEMENT_TONES = ['info', 'celebrate', 'notice'];
const DASHBOARD_CARDS = ['kpis', 'activity', 'plans', 'signups', 'channels', 'stores'];
const DASHBOARD_LANDINGS = ['overview', 'analytics', 'users', 'stores', 'experience', 'support'];
const REFRESH_MINUTES = [0, 1, 5, 15];
const REVIEW_BOUNDS = {
  minDays: [1, 60], minActiveDays: [1, 30], minRecords: [1, 200], gapDays: [30, 365], maxPerYear: [1, 3],
};
const MAX_JSON = 4000;

const DEFAULTS = Object.freeze({
  seasonal_theme: Object.freeze({ mode: 'off', theme: 'christmas', startsOn: '', endsOn: '', holidays: SEASON_IDS }),
  announcement: Object.freeze({ enabled: false, title: '', body: '', tone: 'info', startsOn: '', endsOn: '' }),
  review_prompt: Object.freeze({ enabled: true, minDays: 7, minActiveDays: 5, minRecords: 10, gapDays: 120, maxPerYear: 3 }),
  loading_screen: Object.freeze({ enabled: false, title: '', tagline: '', palette: 'system', holiday: true, startsOn: '', endsOn: '' }),
  owner_dashboard: Object.freeze({ cards: DASHBOARD_CARDS, landing: 'overview', refreshMinutes: 0 }),
});

const isObject = value => !!value && typeof value === 'object' && !Array.isArray(value);
const isDay = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
  && !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
const day = value => (value === '' || value == null ? '' : isDay(value) ? value : null);
// Plain text only: control characters are removed and whitespace runs collapse; the app renders it as text, never HTML.
// eslint-disable-next-line no-control-regex
const text = (value, max) => (typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim() : null)
  ?.slice(0, max) ?? null;

/** Checks one setting. Returns { ok: true, value } with only known fields, or { ok: false, error }. */
function validateConfig(key, raw) {
  if (!CONFIG_KEYS.includes(key)) return { ok: false, error: 'unknown_key' };
  if (!isObject(raw)) return { ok: false, error: 'invalid_value' };
  let size;
  try { size = JSON.stringify(raw).length; } catch { return { ok: false, error: 'invalid_value' }; }
  if (size > MAX_JSON) return { ok: false, error: 'value_too_large' };
  if (key === 'seasonal_theme') {
    const mode = SEASON_MODES.includes(raw.mode) ? raw.mode : null;
    const theme = SEASON_IDS.includes(raw.theme) ? raw.theme : null;
    const startsOn = day(raw.startsOn), endsOn = day(raw.endsOn);
    const holidays = Array.isArray(raw.holidays) ? SEASON_IDS.filter(id => raw.holidays.includes(id)) : null;
    if (!mode || !theme || startsOn === null || endsOn === null || !holidays) return { ok: false, error: 'invalid_season' };
    if (startsOn && endsOn && startsOn > endsOn) return { ok: false, error: 'invalid_dates' };
    if (raw.christmasBonnets !== undefined && typeof raw.christmasBonnets !== 'boolean') return { ok: false, error: 'invalid_season' };
    if (raw.profileDecorations !== undefined && typeof raw.profileDecorations !== 'boolean') return { ok: false, error: 'invalid_season' };
    if (raw.snow !== undefined && typeof raw.snow !== 'boolean') return { ok: false, error: 'invalid_season' };
    if (raw.iconFireworks !== undefined && typeof raw.iconFireworks !== 'boolean') return { ok: false, error: 'invalid_season' };
    const costumes = raw.mascotCostumes;
    if (costumes !== undefined && (!Array.isArray(costumes) || costumes.length > SEASON_IDS.length
      || new Set(costumes).size !== costumes.length || !costumes.every(id => SEASON_IDS.includes(id)))) {
      return { ok: false, error: 'invalid_season' };
    }
    // Stored values are identifiers only. The artwork always ships in the app.
    // Optional for backward compatibility with older rows and clients; absent means off, except iconFireworks: absent means on.
    return { ok: true, value: { mode, theme, startsOn, endsOn, holidays,
      ...(raw.christmasBonnets === undefined ? {} : { christmasBonnets: raw.christmasBonnets }),
      ...(raw.profileDecorations === undefined ? {} : { profileDecorations: raw.profileDecorations }),
      ...(raw.snow === undefined ? {} : { snow: raw.snow }),
      ...(raw.iconFireworks === undefined ? {} : { iconFireworks: raw.iconFireworks }),
      ...(costumes === undefined ? {} : { mascotCostumes: SEASON_IDS.filter(id => costumes.includes(id)) }) } };
  }
  if (key === 'announcement') {
    const title = text(raw.title ?? '', 60), body = text(raw.body ?? '', 240);
    const tone = ANNOUNCEMENT_TONES.includes(raw.tone) ? raw.tone : null;
    const startsOn = day(raw.startsOn), endsOn = day(raw.endsOn);
    if (typeof raw.enabled !== 'boolean' || title === null || body === null || !tone || startsOn === null || endsOn === null)
      return { ok: false, error: 'invalid_announcement' };
    if (raw.enabled && !body) return { ok: false, error: 'announcement_body_required' };
    if (startsOn && endsOn && startsOn > endsOn) return { ok: false, error: 'invalid_dates' };
    return { ok: true, value: { enabled: raw.enabled, title, body, tone, startsOn, endsOn } };
  }
  if (key === 'review_prompt') {
    if (typeof raw.enabled !== 'boolean') return { ok: false, error: 'invalid_review_prompt' };
    const value = { enabled: raw.enabled };
    for (const [field, [min, max]] of Object.entries(REVIEW_BOUNDS)) {
      const n = raw[field];
      if (!Number.isInteger(n) || n < min || n > max) return { ok: false, error: 'invalid_review_prompt' };
      value[field] = n;
    }
    return { ok: true, value };
  }
  if (key === 'loading_screen') {
    const title = text(raw.title ?? '', 24), tagline = text(raw.tagline ?? '', 80);
    const startsOn = day(raw.startsOn), endsOn = day(raw.endsOn);
    if (typeof raw.enabled !== 'boolean' || typeof raw.holiday !== 'boolean' || title === null || tagline === null
      || !LOADING_PALETTES.includes(raw.palette) || startsOn === null || endsOn === null)
      return { ok: false, error: 'invalid_loading_screen' };
    if (startsOn && endsOn && startsOn > endsOn) return { ok: false, error: 'invalid_dates' };
    return { ok: true, value: { enabled: raw.enabled, title, tagline, palette: raw.palette, holiday: raw.holiday, startsOn, endsOn } };
  }
  // owner_dashboard
  const cards = Array.isArray(raw.cards) ? raw.cards.filter((id, i, all) => DASHBOARD_CARDS.includes(id) && all.indexOf(id) === i) : null;
  if (!cards || !DASHBOARD_LANDINGS.includes(raw.landing) || !REFRESH_MINUTES.includes(raw.refreshMinutes))
    return { ok: false, error: 'invalid_dashboard' };
  return { ok: true, value: { cards, landing: raw.landing, refreshMinutes: raw.refreshMinutes } };
}

/** The setting to use: the stored value when it is valid, otherwise the default. */
function configValue(key, raw) {
  const checked = raw == null ? null : validateConfig(key, raw);
  return checked?.ok ? checked.value : DEFAULTS[key];
}

module.exports = {
  PUBLIC_KEYS, OWNER_KEYS, CONFIG_KEYS, SEASON_IDS, SEASON_MODES, ANNOUNCEMENT_TONES, LOADING_PALETTES, DASHBOARD_CARDS,
  DASHBOARD_LANDINGS, REFRESH_MINUTES, REVIEW_BOUNDS, DEFAULTS, isDay, validateConfig, configValue,
};
