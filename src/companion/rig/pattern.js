/*
 * MOVO's plush zodiac. Original Y-up patterns in millimetres. Shapes attach to named joints in rest space, shared by the
 * mobile skin, Blender and the GLB exporter. Nothing in a model, material or clip is derived from financial text.
 */
import { classic } from './classic.js';
import { kit } from './kit.js';
import { guardians } from './guardians.js';

// Coat, face, hooves or nails, blush and neckerchief. A guardian may add tones of its own below.
export const palettes = {
  aries: ['ece1d4', 'f7e9dc', 'c9a78c', 'f0b3a4', '858a6c'],
  taurus: ['7d4a33', 'ecc5a6', '4b3934', 'eba08d', '858a6c'],
  gemini: ['ede3d6', 'f7ecdf', 'd8a596', 'f0b0a0', '858a6c'],
  cancer: ['cd7360', 'e2c9b0', 'b5604f', 'ef8f7c', '989b7e'],
  leo: ['dcb988', 'f4e6d4', 'b98a5c', 'eeb096', '858a6c'],
  virgo: ['eadccb', 'f3e5d5', 'd9b494', 'f0b09c', '858a6c'],
  libra: ['cfbba6', 'eadfd1', 'd8a995', 'efb3a4', '858a6c'],
  scorpio: ['82596c', 'dcbda3', '6c4759', 'e59a94', '858a6c'],
  sagittarius: ['ad6c3e', 'f0dfc8', '5e4b43', 'eba58e', '858a6c'],
  capricorn: ['b9adb2', 'f0e3cf', '5f524f', 'eeb3a5', '858a6c'],
  aquarius: ['708d9b', 'eedfcf', '87766c', 'e9ab9c', '858a6c'],
  pisces: ['6fa8a3', 'efe2cf', '4e8582', 'eeaa9a', '858a6c'],
};
const extra = {
  aries: { tip: 'f8efe3', horn: 'cfa06a' },
  leo: { mane: 'c99a62', tip: 'd8ae78', deep: 'b58550', crease: '9c7a5c' },
};
const accents = { leaf: '196a46', sea: '17749d', plum: '894479', clay: 'b44727' };

export function pattern(sign = 'aries', accent, costume) {
  if (!Object.hasOwn(palettes, sign)) throw new RangeError('invalid_companion');
  if (!guardians[sign]) return classic(sign, accent, costume);
  const joints = [], shapes = [], actors = [];
  const add = (id, parent, at) => { joints.push({ id, parent, at }); return id; };
  add('Root', null, [0, 0, 0]);
  const [coat, light, hoof, blush, trim] = palettes[sign];
  const colors = { coat, light, hoof, blush, trim: Object.hasOwn(accents, accent) ? accents[accent] : trim, ...extra[sign] };
  const { draw, cast = [{}], ...stance } = guardians[sign];
  cast.forEach((part, index) => {
    const { size = 1, origin, colors: own, ...rest } = part, prefix = index ? 'Twin' : '';
    actors.push({ prefix, sign, size, speed: .85 + Object.keys(palettes).indexOf(sign) * .035 + index * .18, ...stance, ...rest });
    draw(kit({ add, shapes }, { prefix, size, origin }), { ...colors, ...own }, costume);
  });
  return { joints, shapes, actors };
}
