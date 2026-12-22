import aquarius from '../../assets/companion/light/light-aquarius.bin';
import aries from '../../assets/companion/light/light-aries.bin';
import cancer from '../../assets/companion/light/light-cancer.bin';
import capricorn from '../../assets/companion/light/light-capricorn.bin';
import gemini from '../../assets/companion/light/light-gemini.bin';
import leo from '../../assets/companion/light/light-leo.bin';
import libra from '../../assets/companion/light/light-libra.bin';
import pisces from '../../assets/companion/light/light-pisces.bin';
import sagittarius from '../../assets/companion/light/light-sagittarius.bin';
import scorpio from '../../assets/companion/light/light-scorpio.bin';
import taurus from '../../assets/companion/light/light-taurus.bin';
import virgo from '../../assets/companion/light/light-virgo.bin';
import { hasLight, setLight } from './mesh.js';

const files = { aquarius, aries, cancer, capricorn, gemini, leo, libra, pisces, sagittarius, scorpio, taurus, virgo };
const PATIENCE = 2500;

// Soft light worked out in Blender (scripts/mascot-rig/light.py). It is a refinement: the companion appears without it
// when the file is missing, late or made for an older shape.
export async function loadLight(sign) {
  if (hasLight(sign) || !Object.hasOwn(files, sign)) return;
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), PATIENCE);
  try {
    const answer = await fetch(files[sign], { signal: stop.signal });
    if (answer.ok) setLight(sign, await answer.arrayBuffer());
  } catch { /* The model estimates its own shade. */ } finally { clearTimeout(timer); }
}
