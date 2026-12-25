import aries from '../assets/galaxy-zodiac/galaxy-aries.webp';
import taurus from '../assets/galaxy-zodiac/galaxy-taurus.webp';
import gemini from '../assets/galaxy-zodiac/galaxy-gemini.webp';
import cancer from '../assets/galaxy-zodiac/galaxy-cancer.webp';
import leo from '../assets/galaxy-zodiac/galaxy-leo.webp';
import virgo from '../assets/galaxy-zodiac/galaxy-virgo.webp';
import libra from '../assets/galaxy-zodiac/galaxy-libra.webp';
import scorpio from '../assets/galaxy-zodiac/galaxy-scorpio.webp';
import sagittarius from '../assets/galaxy-zodiac/galaxy-sagittarius.webp';
import capricorn from '../assets/galaxy-zodiac/galaxy-capricorn.webp';
import aquarius from '../assets/galaxy-zodiac/galaxy-aquarius.webp';
import pisces from '../assets/galaxy-zodiac/galaxy-pisces.webp';
import ariesParts from '../assets/galaxy-zodiac/galaxy-parts-aries.webp';
import taurusParts from '../assets/galaxy-zodiac/galaxy-parts-taurus.webp';
import geminiParts from '../assets/galaxy-zodiac/galaxy-parts-gemini.webp';
import cancerParts from '../assets/galaxy-zodiac/galaxy-parts-cancer.webp';
import leoParts from '../assets/galaxy-zodiac/galaxy-parts-leo.webp';
import virgoParts from '../assets/galaxy-zodiac/galaxy-parts-virgo.webp';
import libraParts from '../assets/galaxy-zodiac/galaxy-parts-libra.webp';
import scorpioParts from '../assets/galaxy-zodiac/galaxy-parts-scorpio.webp';
import sagittariusParts from '../assets/galaxy-zodiac/galaxy-parts-sagittarius.webp';
import capricornParts from '../assets/galaxy-zodiac/galaxy-parts-capricorn.webp';
import aquariusParts from '../assets/galaxy-zodiac/galaxy-parts-aquarius.webp';
import piscesParts from '../assets/galaxy-zodiac/galaxy-parts-pisces.webp';
import small from '../assets/galaxy-zodiac/galaxy-small.webp';
import blink from '../assets/galaxy-zodiac/galaxy-blink.webp';
import rigs from './galaxyRigs.json';

const order = [
  'aries', 'taurus', 'gemini', 'cancer', 'leo', 'virgo', 'libra', 'scorpio', 'sagittarius', 'capricorn', 'aquarius', 'pisces',
];
/** Where one sign is on the two shared pictures of scripts/galaxy-mascots/finish.py. */
export const smallOf = id => ({ sheet: small, frame: order.indexOf(id), columns: 4, rows: 3 });
export const blinkOf = id => ({ sheet: blink, frame: order.indexOf(id), columns: 3, rows: 4 });

/** The sheet of poses of every sign, and its layers for the motion engine. */
export const sprites = { aries, taurus, gemini, cancer, leo, virgo, libra, scorpio, sagittarius, capricorn, aquarius, pisces };
const layers = {
  aries: ariesParts, taurus: taurusParts, gemini: geminiParts, cancer: cancerParts, leo: leoParts, virgo: virgoParts,
  libra: libraParts, scorpio: scorpioParts, sagittarius: sagittariusParts, capricorn: capricornParts, aquarius: aquariusParts, pisces: piscesParts,
};

const picture = src => new Promise((done, failed) => {
  const image = new Image();
  image.onload = () => done(image);
  image.onerror = failed;
  image.src = src;
});

let last = {};
/** Everything a performance needs: the engine and two pictures. Only the last character is kept. */
export function castOf(id) {
  if (last.id !== id) {
    const cast = Promise.all([import('./galaxyStage'), picture(sprites[id]), picture(layers[id])])
      .then(([{ openGalaxyStage }, sheet, parts]) => ({ openGalaxyStage, sheet, parts, rig: rigs[id] }));
    last = { id, cast };
    cast.catch(() => { if (last.cast === cast) last = {}; });
  }
  return last.cast;
}
