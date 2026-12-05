// Original, local-only decorative SVG geometry. Coordinates are in the source art's viewBox.
// [centre x, brim y, width, tilt]. Twin mascots receive two fitted hats.
export const PLUSH_BONNETS = Object.freeze({
  aries: [[160, 67, 90, -7]], taurus: [[159, 68, 96, -5]],
  gemini: [[108, 108, 81, -12], [219, 104, 79, 10]],
  cancer: [[160, 113, 85, -8]], leo: [[177, 71, 98, 7]],
  virgo: [[169, 74, 94, -8]], libra: [[165, 74, 100, 5]],
  scorpio: [[113, 149, 88, -9]], sagittarius: [[212, 70, 94, 7]],
  capricorn: [[106, 79, 101, -12]], aquarius: [[146, 65, 89, -7]],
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
// Static, trusted shapes only. No external links, IDs, user text or script.
export const BONNET_ART = [
  ['path', { d: 'M-43 0Q-38-34-12-49Q11-61 35-44Q49-34 56-17L40-11Q27-30 13-24L38 0Z', fill: '#a91c35', stroke: '#82142a', strokeWidth: 2, strokeLinejoin: 'round' }],
  ['path', { d: 'M-32-9Q-21-36-2-44Q15-50 32-40Q5-46-8-25L-14-5Z', fill: '#e34857', opacity: .85 }],
  ['path', { d: 'M-45-4Q-28-10-10-5Q10-9 30-5Q46-9 47 2Q47 14 36 15L-36 15Q-49 14-48 4Z', fill: '#fff8ea', stroke: '#d8cbbd', strokeWidth: 1.8 }],
  ['path', { d: 'M-39 8Q-22 12-5 8M6 8Q22 12 38 8', fill: 'none', stroke: '#e7dacb', strokeWidth: 2, strokeLinecap: 'round' }],
  ['circle', { cx: 51, cy: -15, r: 12, fill: '#fff8ea', stroke: '#d8cbbd', strokeWidth: 1.8 }],
  ['path', { d: 'M45-17q2-5 7-5', fill: 'none', stroke: '#ffffff', strokeWidth: 2.5, strokeLinecap: 'round' }],
];
// Used in the existing Aries SVG string renderer; only a fixed, developer-authored transform is passed.
export function classicBonnetMarkup() {
  const attrs = a => Object.entries(a).map(([k,v]) => `${k.replace(/[A-Z]/g, m => '-' + m.toLowerCase())}="${v}"`).join(' ');
  return `<g data-christmas-bonnet="true" aria-hidden="true" transform="${bonnetTransform([180, 102, 119, -7])}">${BONNET_ART.map(([tag,a]) => `<${tag} ${attrs(a)}/>`).join('')}</g>`;
}
