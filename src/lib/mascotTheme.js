import { ZODIAC } from './homeHero';

// The setting is a sign ID, never a color, URL or CSS supplied by a backup.
// Artwork determines the scene (for example Aquarius is the water bearer).
const scenes = {
  aries: ['ember', '#bd4234'],
  taurus: ['garden', '#137354'],
  gemini: ['nebula', '#6945cc'],
  cancer: ['water', '#145fba'],
  leo: ['dunes', '#ad5512'],
  virgo: ['garden', '#28754d'],
  libra: ['sky', '#6355bd'],
  scorpio: ['dunes', '#6536b6'],
  sagittarius: ['nebula', '#803da9'],
  capricorn: ['water', '#136770'],
  aquarius: ['water', '#086ca3'],
  pisces: ['water', '#036e89'],
};

export const galaxySigns = ZODIAC.map(sign => ({
  ...sign, style: 'galaxy:' + sign.id, effect: scenes[sign.id][0], color: scenes[sign.id][1],
}));

export function resolveGalaxy(style, platinum) {
  return platinum === true ? galaxySigns.find(sign => sign.style === style) : undefined;
}

// Derive the appearance at render time, never overwrite a saved accent, photo or hero.
// A changed plan, personal opt-out or unknown mascot immediately restores the old theme.
export function mascotTheme(prefs, platinum) {
  if (platinum !== true || prefs?.matchMascot === false) return undefined;
  const style = prefs?.mascotStyle;
  const sign = galaxySigns.find(item => style === item.style || style === 'plush:' + item.id);
  return sign && style !== sign.style ? { ...sign, style } : sign;
}

// Share the scene across customer content and sheets portalled to the root.
// The only input is a sign resolved from the built-in catalog above.
export function mascotClasses(scene, paused) {
  return (scene ? ' has-mascot-scene habitat-' + scene.effect : '') +
    (paused === true ? ' mascot-paused' : '');
}

const manualChoices = new Set(['accent', 'homeHero', 'scenery']);
export function appearancePatch(prefs, key, value, platinum) {
  const patch = { [key]: value };
  if (key === 'accent') patch.navAccent = 'app';
  // Picking a background by hand stops the seasonal rotation (lib/seasonalScenery.js).
  if (key === 'scenery') patch.seasonalScenery = false;
  // Apply the user's explicit choice together with the switch in one preference write.
  if ((manualChoices.has(key) || (key === 'seasonalScenery' && value === true)) && mascotTheme(prefs, platinum)) patch.matchMascot = false;
  return patch;
}
