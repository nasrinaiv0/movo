import steps from './galaxyRunSteps.json';
import aries from '../assets/galaxy-zodiac/galaxy-run-aries.webp';
import taurus from '../assets/galaxy-zodiac/galaxy-run-taurus.webp';
import pisces from '../assets/galaxy-zodiac/galaxy-run-pisces.webp';

const sheets = { aries, taurus, pisces };

/**
 * Eight footfalls per character in one strip of four by two, built from its own drawings by
 * scripts/galaxy-mascots/build.py. `steps` says where the body is in each one: x, y and turn.
 */
const runs = Object.fromEntries(Object.entries(sheets).map(([sign, sheet]) => [sign, { sheet, ...steps[sign] }]));
export default runs;
