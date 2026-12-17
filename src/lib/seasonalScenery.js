/*
 * The four original vector landscapes share a horizon and an open sky. Manual snow and photos are separate.
 *
 * Seasons are meteorological (whole months). Countries mostly south of the equator get the opposite season; every
 * other country, including the tropics, follows the northern calendar, so December is winter for the Philippines.
 */
export const SEASONS = ['winter', 'spring', 'summer', 'autumn'];
const SOUTHERN = new Set(['AR', 'AU', 'BO', 'BR', 'BW', 'CL', 'FJ', 'LS', 'MG', 'MU', 'MW', 'MZ', 'NA', 'NZ', 'PE', 'PY', 'SZ', 'UY', 'ZA', 'ZM', 'ZW']);

/** The season for a date and an ISO country code. */
export function seasonFor(date = new Date(), country = '') {
  const month = date.getMonth(); // 0 = January
  const north = [0, 0, 1, 1, 1, 2, 2, 2, 3, 3, 3, 0][month];
  return SEASONS[SOUTHERN.has(String(country).toUpperCase()) ? (north + 2) % 4 : north];
}

export const WINTER_SCENE = 'season-winter';
export const sceneIdFor = (season) => (season === 'winter' ? WINTER_SCENE : `season-${season}`);

/** Seasonal backgrounds are on unless the person turned them off, or picked a background before this existed. */
export const seasonalOn = (prefs) => (typeof prefs.seasonalScenery === 'boolean' ? prefs.seasonalScenery : !prefs.scenery);

/** The scenery id to paint: the season's scene when seasonal backgrounds are on, else the person's own choice. */
export function effectiveScenery(prefs, date = new Date()) {
  return seasonalOn(prefs) ? sceneIdFor(seasonFor(date, prefs.country)) : prefs.scenery || '';
}

// Immutable app paths only. The calendar and device snapshot never supply a URL.
export function seasonSceneUrl(season) {
  return SEASONS.includes(season) ? '/seasons/' + season + '.webp' : '';
}

export const SEASON_SCENES = SEASONS.map(season => ({
  id: sceneIdFor(season), season, name: season[0].toUpperCase() + season.slice(1),
  src: seasonSceneUrl(season), thumb: seasonSceneUrl(season).replace('.webp', '-small.webp'),
}));

export function sceneryForDay(prefs, day, festival) {
  if (!seasonalOn(prefs)) return null;
  const [y, m, d] = day.split('-').map(Number);
  const landscape = seasonFor(new Date(y, m - 1, d, 12), prefs.country);
  return {
    landscape,
    festival: prefs.seasonalDecor !== false ? festival?.id : undefined,
    animate: landscape !== 'winter' || prefs.fallingSnow !== false,
  };
}
