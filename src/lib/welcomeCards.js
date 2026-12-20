import { FINISHES, MOVO_FACES } from './cardFaces';
import { LOGO_TONES, MARK_PATHS } from '../components/MovoLogo';

// One print per finish for both the first paint and the beveled WebGL cards.
// Only MOVO illustration constants enter these self-contained textures.
export const WELCOME_LOOP_MS = 9400;

const gradient = (id, colors) => `<linearGradient id="${id}" x1="0" y1="0" x2="1" y2=".6">
  ${colors.map((color, i) => `<stop offset="${i / (colors.length - 1)}" stop-color="${color}"/>`).join('')}
</linearGradient>`;

function gold() {
  // Hammered triangles, sun disc and an enameled fox mask.
  return `<defs>
    <pattern id="texture" width="14" height="12" patternUnits="userSpaceOnUse">
      <path d="M0 12 7 0l7 12Z" stroke="#fff7ce" fill="none" stroke-width=".55"/>
      <path d="M2.8 10.4 7 3.2l4.2 7.2Z" fill="#744216" opacity=".5"/>
    </pattern>
    ${gradient('sun', ['#fff1b7', '#f1b646', '#99521c'])}
    ${gradient('ivory', ['#fffdf3', '#ffedc2', '#d69a45'])}
  </defs>
  <rect width="160" height="102" fill="url(#texture)" opacity=".38"/>
  <circle cx="103" cy="51" r="39" fill="#37210f" opacity=".94"/>
  <circle cx="103" cy="51" r="36" fill="url(#sun)" stroke="#ffe5a3" stroke-width=".8"/>
  <path d="M42 67 74 57 67 66 119 50 107 59 160 33M0 81 34 71l-8 7 36-10" stroke="#fff2bf" stroke-width="1.2" fill="none"/>
  <g transform="translate(102 50) rotate(10)" stroke-linejoin="round">
    <path d="M-22-28 Q-12-24-8-16 Q0-19 8-16 Q14-24 22-28 L20-5 Q25 10 11 17 L4 25 Q0 28-4 25 L-11 17 Q-25 10-20-5Z" fill="url(#ivory)" stroke="#542b12" stroke-width="1.2"/>
    <path d="M0-15 3-9 0-3-3-9Z M-20-23l10 10-8 5ZM20-23 10-13l8 5Z M-19 5l13 6-10-2ZM19 5 6 11l10-2Z" fill="#ad3619"/>
    <path d="M-16-4Q-13 6-4 5Q-6-2-16-4 M16-4Q13 6 4 5Q6-2 16-4 M-3 16Q0 13 3 16L0 19Z" fill="#371c13"/>
    <path d="M-10-7l5 3M10-7 5-4" stroke="#ad3619" fill="none" stroke-width="2.2" stroke-linecap="round"/>
  </g>`;
}

function platinum() {
  // A prismatic folded crane over a repeating six-point weave.
  return `<defs><pattern id="texture" width="26" height="15" patternUnits="userSpaceOnUse">
    <path d="M0 0h26L0 15h26ZM0 0l13 7.5V0M0 0l4.33 7.5L0 15M26 0l-4.33 7.5L26 15M0 7.5h26" stroke="#443665" stroke-width=".5" fill="none"/>
  </pattern>${gradient('prism', LOGO_TONES.platinum.metal.light)}</defs>
  <rect width="160" height="102" fill="url(#texture)" opacity=".27"/>
  <circle cx="111" cy="49" r="40" fill="url(#prism)" opacity=".88"/>
  <g stroke="#eefafa" stroke-width=".5" stroke-linejoin="round">
    <path fill="#636596" d="M50 50 65 38 91 53 139 20 115 61 96 73 65 43Z"/>
    <path fill="#383360" d="M74 13 96 73 112 54Z"/>
    <path fill="#aca3da" d="M74 13 92 52 112 54Z"/>
    <path fill="#6172a4" d="M96 73 112 54 157 43 115 62Z"/>
    <path fill="#a4e3ea" d="M112 54 115 62 157 43Z"/>
    <path fill="#8879b8" d="M96 73 112 54 92 52Z"/>
    <path fill="#f6c9dc" d="M92 52 96 73 84 62Z"/>
  </g>`;
}

function silver() {
  // Frosted ridges and a scalloped wave engraving.
  return `<defs><pattern id="texture" width="20" height="10" patternUnits="userSpaceOnUse">
    <path d="M0 10a10 10 0 0 1 20 0M2.5 10a7.5 7.5 0 0 1 15 0M5 10a5 5 0 0 1 10 0M7.5 10a2.5 2.5 0 0 1 5 0" stroke="#f4fbff" fill="none" stroke-width=".85"/>
  </pattern>${gradient('ridge', ['#8494a4', '#3b526b', '#182631'])}</defs>
  <circle cx="105" cy="42" r="30" fill="#fafdff"/>
  <path fill="#8093a7" d="M0 80 64 45l12 5 56-25 28 13v64H0Z"/>
  <path fill="url(#ridge)" d="M0 92 53 63 73 50 92 30h11l18 17 39 24v31H0Z"/>
  <path fill="#f5fbff" d="M73 50 92 30h11l18 17-15-6 1 7-10-11-9 17 3-12Z"/>
  <path fill="#182634" d="M0 89Q95 83 160 48v54H0Z"/>
  <path fill="url(#texture)" opacity=".6" d="M42 86Q95 83 160 48v54H42Z"/>`;
}

function print(key, illustration) {
  const { name } = FINISHES[key];
  const { c1, c2, c3, glow } = MOVO_FACES[key];
  const colors = key === 'platinum' ? LOGO_TONES.platinum.metal.mid : [c2, c1, glow, c3, c2, c1];
  const ink = { gold: '#38220f', platinum: '#28253c', silver: '#17212c' }[key];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="510" viewBox="0 0 160 102">
    <defs>${gradient('metal', colors)}${gradient('chip', [c2, glow, c1, c2])}</defs>
    <rect width="160" height="102" fill="url(#metal)"/>
    ${illustration}
    <path d="M0 0H59L42 68H0Z" fill="url(#metal)" opacity=".52"/>
    <path fill="${ink}" d="M0 73H76L90 102H0Z"/>
    <g font-family="Arial, sans-serif" font-weight="bold">
      <g transform="translate(10 9) scale(.135)">
        <path fill="${ink}" d="${MARK_PATHS.body}"/>
        <path fill="${glow}" d="${MARK_PATHS.flapLeft}"/>
        <path fill="${c3}" d="${MARK_PATHS.flapRight} ${MARK_PATHS.clasp}"/>
        <circle cx="94" cy="76" r="5" fill="${ink}"/>
      </g>
      <text x="29" y="21.5" font-size="12" fill="${ink}">MOVO</text>
      <text x="12" y="91" font-size="10" letter-spacing="1.2" fill="${glow}">${name.toUpperCase()}</text>
    </g>
    <g stroke="${ink}" fill="none" stroke-width="1.2" stroke-linecap="round">
      <path d="M37 45q1 2 0 4M40 43q2 4 0 8M43 41q3 6 0 12M46 39q4 8 0 16"/>
      <rect x="11" y="39" width="21" height="16" rx="3" fill="url(#chip)" stroke-width=".6"/>
      <path d="M11 44h7v6h-7M32 44h-7v6h7M16 39l2 5m0 6-2 5m11-16-2 5m0 6 2 5" stroke-width=".55"/>
    </g>
    <rect x=".8" y=".8" width="158.4" height="100.4" rx="13" stroke="url(#metal)" stroke-width="1.6" fill="none"/>
    <rect x="3" y="3" width="154" height="96" rx="11" stroke="${glow}" stroke-width=".65" opacity=".85" fill="none"/>
  </svg>`;
  return { name, src: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg) };
}

export const WELCOME_CARDS = [print('gold', gold()), print('platinum', platinum()), print('silver', silver())];

// Hold for the first 72% of each beat. Exchange the print when the plate is edge-on.
export function welcomeCardPose(elapsed) {
  const beat = elapsed / WELCOME_LOOP_MS * WELCOME_CARDS.length;
  const progress = Math.max(0, (beat % 1 - .72) / .28);
  const angle = Math.PI * (1 - Math.cos(Math.PI * progress)) / 2;
  const flipped = progress >= .5 ? 1 : 0;
  const hold = Math.max(0, .72 - beat % 1) * WELCOME_LOOP_MS / WELCOME_CARDS.length;
  return { index: (Math.floor(beat) + flipped) % WELCOME_CARDS.length, turn: angle - flipped * Math.PI, hold };
}
