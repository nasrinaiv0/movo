/*
 * MOVO's own card pictures and Live loops (owner request, 2026-12-22). Each one is drawn by scripts/card-art, so every
 * platform may show them, iPhone included. [key, category, ink, title?]: the files are /card-art/<key>.webp,
 * <key>-t.webp and, for Live, <key>.mp4. The iPhone release checks their exact bytes (scripts/card-art/files.json).
 */
export const CARD_ART = [
  ['premium-01', 'Premium', 'light', 'Spirit Flame'],
  ['premium-02', 'Premium', 'light', 'Thunder'],
  ['premium-03', 'Premium', 'light', 'Tide'],
  ['premium-04', 'Premium', 'light', 'Twin Blades'],
  ['premium-05', 'Premium', 'dark', 'Gold Silk'],
  ['premium-06', 'Premium', 'light', 'Emerald'],
  ['premium-07', 'Premium', 'light', 'Sapphire'],
  ['premium-08', 'Premium', 'light', 'Black Marble'],
  ['premium-09', 'Premium', 'dark', 'Pearl'],
  ['premium-10', 'Premium', 'light', 'Moonrise'],
  ['live-01', 'Live', 'light', 'Aurora'],
  ['live-02', 'Live', 'light', 'Neon Grid'],
  ['live-03', 'Live', 'light', 'Ocean'],
  ['live-04', 'Live', 'light', 'Silk'],
  ['live-05', 'Live', 'light', 'Snowfall'],
  ['live-06', 'Live', 'light', 'Spirit Flame'],
  ...['light', 'light', 'light', 'dark', 'light', 'light'].map((ink, i) => [`scenery-0${i + 1}`, 'Scenery', ink]),
  ['characters-01', 'Characters', 'light', 'Aries'],
  ['characters-02', 'Characters', 'light', 'Taurus'],
  ['characters-03', 'Characters', 'dark', 'Gemini'],
  ['characters-04', 'Characters', 'light', 'Cancer'],
  ['characters-05', 'Characters', 'light', 'Leo'],
  ['characters-06', 'Characters', 'dark', 'Virgo'],
  ['characters-07', 'Characters', 'light', 'Libra'],
  ['characters-08', 'Characters', 'light', 'Scorpio'],
  ['characters-09', 'Characters', 'light', 'Sagittarius'],
  ['characters-10', 'Characters', 'light', 'Capricorn'],
  ['characters-11', 'Characters', 'light', 'Aquarius'],
  ['characters-12', 'Characters', 'light', 'Pisces'],
  ...['light', 'light', 'light', 'light', 'light'].map((ink, i) => [`dark-0${i + 1}`, 'Dark', ink]),
  ...['light', 'light', 'light', 'light'].map((ink, i) => [`gaming-0${i + 1}`, 'Gaming', ink]),
  ...['light', 'light', 'light', 'light', 'light', 'light'].map((ink, i) => [`nature-0${i + 1}`, 'Nature & Space', ink]),
  ...['dark', 'dark', 'light', 'light', 'dark'].map((ink, i) => [`minimal-0${i + 1}`, 'Minimal', ink]),
];

const FOLDER = '/card-art/';
export const CARD_ART_THEMES = CARD_ART.map(([key, genre, ink, title]) => ({
  id: `movo-${key}`, name: title || `${genre} ${key.slice(-2)}`, title, genre, ink, wallpaper: true, original: true, premium: genre === 'Premium',
  src: `${FOLDER}${key}.webp`, thumb: `${FOLDER}${key}-t.webp`, video: genre === 'Live' ? `${FOLDER}${key}.mp4` : undefined,
}));

const seedOf = value => { let seed = 0; for (const char of String(value)) seed = (Math.imul(seed, 31) + char.charCodeAt(0)) >>> 0; return seed; };

/**
 * The MOVO picture that stands in for a saved style this build may not show (iPhone, lib/assetRights.js): same
 * category, and always the same picture for the same saved style. `light` keeps to pictures that take white text.
 */
export function standInArt(id, genre, { light = false } = {}) {
  const list = CARD_ART_THEMES.filter(theme => theme.genre === genre && (!light || theme.ink === 'light'));
  return list.length ? list[seedOf(id) % list.length] : null;
}
