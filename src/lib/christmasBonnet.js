import { SEASON_IDS } from './appConfigRules';

// Original, local-only decorative SVG geometry. Coordinates are in the source art's viewBox.
// [centre x, brim y, width, tilt]. Twin mascots receive two fitted hats.
export const PLUSH_BONNETS = Object.freeze({
  aries: [[160, 67, 90, -7]], taurus: [[159, 68, 96, -5]],
  gemini: [[108, 108, 81, -12], [219, 104, 79, 10]],
  cancer: [[160, 99, 85, -8]], leo: [[177, 71, 98, 7]],
  virgo: [[169, 74, 94, -8]], libra: [[165, 74, 100, 5]],
  scorpio: [[113, 149, 88, -9]], sagittarius: [[212, 70, 94, 7]],
  capricorn: [[106, 79, 101, -12]], aquarius: [[146, 56, 78, -7]],
  pisces: [[165, 79, 84, -13], [153, 202, 88, 10]],
});
export const GUARDIAN_BONNETS = Object.freeze({
  taurus: [[64, 29, 42, -5]], gemini: [[43, 28, 31, -8], [83, 29, 31, 9]],
  cancer: [[64, 32, 41, -7]], leo: [[64, 33, 43, 7]],
  virgo: [[64, 33, 42, -8]], libra: [[64, 30, 43, 5]],
  scorpio: [[64, 30, 42, -6]], sagittarius: [[64, 33, 43, 7]],
  capricorn: [[65, 32, 42, -9]], aquarius: [[65, 29, 42, -5]], pisces: [[65, 33, 42, 8]],
});
export function christmasBonnetsEnabled(config, seasonalDecor) {
  return config?.christmasBonnets === true && seasonalDecor !== false;
}
export function bonnetTransform([x, y, width, tilt]) {
  return `translate(${x} ${y}) rotate(${tilt}) scale(${width / 100})`;
}

// The existing independent switch also works in releases before the costume calendar.
// A scheduled local accessory takes precedence for its own dates only.
export function activeMascotCostume(config, season, seasonalDecor) {
  if (seasonalDecor === false) return false;
  const id = season?.id;
  if (SEASON_IDS.includes(id) && Array.isArray(config?.mascotCostumes) && config.mascotCostumes.includes(id)) return id;
  return christmasBonnetsEnabled(config, seasonalDecor) ? 'christmas' : false;
}

export function costumeId(value) {
  return value === true ? 'christmas' : SEASON_IDS.includes(value) ? value : false;
}

// Fixed SVG primitives, shared by the React and standalone SVG renderers.
// Brims are centered on (0, 0). Every costume fits the same tilted source bounds.
const shape = (d, fill, stroke, strokeWidth = 1.8) => ['path', {
  d, fill, ...(stroke ? { stroke, strokeWidth, strokeLinejoin: 'round', strokeLinecap: 'round' } : {}),
}];
const bead = (cx, cy, r, fill, stroke) => ['circle', { cx, cy, r, fill, ...(stroke ? { stroke, strokeWidth: 1.6 } : {}) }];
const gold = '#ffcf59', cream = '#fff8e6', rim = '#ac5423';
const star = (x, y, size) => shape(`M${x} ${y-size}l${size*.32} ${size*.68} ${size*.68} ${size*.32} ${-size*.68} ${size*.32} ${-size*.32} ${size*.68} ${-size*.32} ${-size*.68} ${-size*.68} ${-size*.32} ${size*.68} ${-size*.32}Z`, gold);

export const BONNET_ART = [
  shape('M-43 1Q-38-41-8-51Q14-60 32-45Q48-35 53-18L41-11Q32-28 18-27Q30-19 36 1Z', '#ab132f', '#77122a', 2),
  shape('M-40-3Q-27-53 1-52Q22-54 38-33Q18-43 9-27L4-13Z', '#de2343'),
  shape('M-31-16Q-20-44 5-47Q-14-39-15-8ZM17-46Q33-43 42-27L32-34Z', '#ff5860'),
  shape('M6-32Q21-40 32-30Q19-34 10-20Z', '#8b183a'),
  shape('M-47-2Q-46-12-34-10Q-23-16-14-10Q-5-15 5-10Q13-14 24-9Q39-11 42-3Q51 0 44 10Q39 16 27 12Q20 17 10 12Q0 17-10 12Q-20 17-29 12Q-47 17-47-2Z', '#e0d8dc', '#ab8880'),
  shape('M-46-3Q-43-11-33-8Q-21-14-14-8Q-4-13 6-8Q12-12 24-7Q41-9 42 1Q41 10 26 7Q17 12 10 7Q0 12-9 7Q-20 12-28 7Q-43 12-46-3Z', '#fff9f0'),
  shape('M-39-2Q-32-5-25-4M-17-3Q-11-6-5-4M6-3Q13-6 17-3', 'none', '#fff', 3),
  shape('M38-15Q37-24 45-25Q50-32 55-25Q63-25 62-16Q66-10 59-6Q56 1 48-4Q40-2 40-10Z', '#e3d6d8', '#a77470', 1.4),
  bead(51,-17,10,cream), bead(48,-20,4,'#ffffff'),
  shape('M-28-1Q-39-1-38-11L-34-10L-30-16Q-25-12-26-5Q-21-14-14-10L-15-6L-11-3Q-19 2-28-1Z','#14774d','#0a4c36',1.3),
  bead(-27,-2,4,'#df1536','#9c1430'), bead(-22,1,3.1,'#ff4050','#9c1430'), bead(-28,-3,1.4,cream),
];
const newYear = [
  shape('M-43 3L-46-35L-26-21L-20-46L-9-25L1-50L14-23L28-42L28-18L45-33L41 6Z','#df8d28',rim),
  shape('M-41-29L-26-15L-19-35L-10-17L2-41L14-15L25-32L25-13L41-25L36-2L-36-2Z','#352671'),
  shape('M-34-6L-21-25L-10-10L0-32L12-11L22-20L30-3Z','#7451dc'),
  shape('M-43-4Q-6-10 42-3L41 10Q0 16-43 10Z',gold,rim),
  shape('M-38 1Q-3-4 37 1','none',cream,3),
  shape('M0-14L10 1L0 13L-10 1Z','#7ccdfc',rim),
  shape('M0-10L5-1L-4 3Z',cream),
  ...[-44,-20,28,45].map((x,i)=>bead(x,[-35,-46,-42,-33][i],4,gold,rim)),
  star(1,-49,12), star(-23,-10,6), star(23,-10,6),
];
const lunar = [
  shape('M-42-3Q-42-38 0-44Q40-40 42-3Z','#b50d2b','#7e1525',2),
  shape('M-36-8Q-33-34 0-41Q24-35 30-10Z','#eb2939'),
  shape('M-15-6Q-15-30 0-41Q13-31 16-7M-36-4Q-36-29 0-42Q35-30 36-3','none',gold,2.4),
  shape('M-45-7Q-2-15 45-7L44 10Q6 16-44 10Z','#672141','#8b1429',2),
  shape('M-42-5Q0-12 42-5M-41 8Q0 13 41 8','none',gold,3),
  ...[-32,-20,20,32].map(x=>bead(x,1,2.5,gold)),
  bead(0,-45,8,gold,rim), bead(-2,-48,3,cream),
  shape('M0-16L14-2L0 13L-14-2Z',gold,rim),
  shape('M0-10L8-2L0 7L-8-2Z','#d71d26'),star(0,-2,6),
];
const valentine = [
  shape('M-43 8Q-25-20 0-16Q34-18 43 8L25 2L16 13L0-7L-19 14L-27 3Z','#c51454','#94124b'),
  shape('M-3-20Q-41-66-46-30Q-51-1-33 1Q-18 2-2-12Q17 2 35 1Q49-2 47-31Q41-64-3-20Z','#e92c6d','#9b164c'),
  shape('M-11-22Q-42-54-41-24Q-37-34-11-16ZM10-22Q44-54 42-22Q36-35 11-16Z','#ff95b7'),
  shape('M-8-12Q-23-25-34-17Q-24-2-8-12ZM9-12Q25-25 34-18Q25-2 9-12Z','#ad1551'),
  shape('M0-26C-8-39-26-26-13-12L0-1L13-12C27-28 9-39 0-26Z','#ffda71',rim),
  shape('M0-20C-5-31-17-24-9-16L0-8L9-16C17-24 5-30 0-20Z','#fc497b'),
  bead(-6,-22,2.8,cream),star(31,-31,6),
];
const eid = [
  shape('M-43 2L-41-24Q-25-36 1-36Q34-34 42-21L43 2Z','#096358','#104848'),
  shape('M-36-5L-35-23Q-14-31 5-32L30-11L24-7Z','#139577'),
  shape('M-39-21Q-24-30 0-30Q27-30 40-19','none',gold,2),
  shape('M-42-8Q-3-15 43-7L43 8Q0 16-42 9Z','#064d4f',gold,2.4),
  shape('M-38 4L-31-4L-22 4L-15-5L-5 5L6-5L16 5L25-3L36 4','none','#f8c45c',2.5),
  shape('M9-55A23 23 0 1 0 22-18A19 19 0 0 1 9-55Z',gold,rim,1.4),
  shape('M1-51Q-14-41-8-26Q-18-42 1-51Z',cream), star(16,-36,10), bead(28,-27,2.2,cream),
];
const halloween = [
  shape('M-33-4L-14-47Q-11-59 4-58L36-48L43-34L22-40L18-32L30-5Z','#372062','#22183c',2),
  shape('M-22-15L-9-45Q-6-56 4-53L27-47L6-46L-6-13Z','#7546bd'),
  shape('M-27-18Q-4-12 24-22L29-8L-31-4Z','#fe801e','#873032'),
  shape('M-47 0Q-34-8-16-7L32-11Q49-12 48-4Q35 9 4 11Q-18 15-46 7Z','#48277d','#21123e',2),
  shape('M-40 3Q-16-2 9-1Q31-2 42-7','none','#a07cff',3),
  shape('M-10-22H10V-5H-10Z',gold,rim), shape('M-5-18H5V-10H-5Z','#36205e'),
  star(1,-33,7),bead(12,-42,1.9,cream),
];
const marigold = (x,y,shade) => [
  ...Array.from({length:6}, (_,i) => bead(x+Math.round(7*Math.cos(Math.PI*i/3)), y+Math.round(7*Math.sin(Math.PI*i/3)),5.8,shade)),
  bead(x,y,6,'#ac3433'),bead(x-1,y-1,3,cream),
];
const diwali = [
  shape('M-43 3Q-32-28 0-25Q31-25 44 4L36 10Q0-12-36 10Z','#c83837','#98283b'),
  shape('M1-58Q7-43 12-39Q20-21 1-16Q-17-21-10-39Q-3-45 1-58Z','#ff8a25',rim),
  shape('M1-46Q14-26 1-23Q-11-26 1-46Z','#ffed96'),
  shape('M-21-26Q0-21 21-26Q14-9 1-9Q-14-9-21-26Z','#a52d6c',gold,2.5),
  ...marigold(-35,-1,'#ff9b32'),...marigold(-18,-6,'#ffd855'),
  ...marigold(35,-1,'#ff9b32'),...marigold(18,-6,'#ffd855'),...marigold(0,0,'#fc7731'),
];
const costumes = Object.freeze({ christmas: BONNET_ART, new_year: newYear, lunar_new_year: lunar, valentines: valentine, eid, halloween, diwali });
export function costumeArt(value) {
  const id = costumeId(value);
  return id ? costumes[id] : [];
}

// Only whitelisted identifiers and developer-authored geometry enter the SVG string.
export function classicBonnetMarkup(value = true) {
  const id = costumeId(value);
  if (!id) return '';
  const attrs = a => Object.entries(a).map(([k,v]) => `${k.replace(/[A-Z]/g, m => '-' + m.toLowerCase())}="${v}"`).join(' ');
  const christmas = id === 'christmas' ? ' data-christmas-bonnet="true"' : '';
  return `<g data-mascot-costume="${id}"${christmas} aria-hidden="true" transform="${bonnetTransform([180, 102, 119, -7])}">${costumeArt(id).map(([tag,a]) => `<${tag} ${attrs(a)}/>`).join('')}</g>`;
}
