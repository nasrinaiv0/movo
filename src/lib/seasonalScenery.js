/*
 * Seasonal scenery (owner, 2026-12-14): the app background follows the seasons. Winter uses the grey snow scene
 * (assets/snow-gray.webp); spring, summer and autumn are drawn here in the same composition (a mountain valley with
 * misty ranges, a forest and framing trees), so they read as one set. All art is original and generated in code.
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

export const WINTER_SCENE = 'snow-gray';
export const sceneIdFor = (season) => (season === 'winter' ? WINTER_SCENE : `season-${season}`);

/** Seasonal backgrounds are on unless the person turned them off, or picked a background before this existed. */
export const seasonalOn = (prefs) => (typeof prefs.seasonalScenery === 'boolean' ? prefs.seasonalScenery : !prefs.scenery);

/** The scenery id to paint: the season's scene when seasonal backgrounds are on, else the person's own choice. */
export function effectiveScenery(prefs, date = new Date()) {
  return seasonalOn(prefs) ? sceneIdFor(seasonFor(date, prefs.country)) : prefs.scenery || '';
}

/*
 * Each palette runs from the haze of the far ranges (first) to the nearest, darkest layer (last). `leaf` colours the
 * deciduous trees mixed into the valley forest; `bits` are the drifting petals, light motes or leaves.
 */
const PALETTES = {
  spring: {
    sky: ['#cfe0ef', '#e8eef4', '#f6eef0'], sun: '#fff8ee', haze: '#eef1f4',
    ranges: ['#b9c5d6', '#a9bacd', '#9fb5b8', '#88a796', '#6f9479'], conifer: ['#3f6b55', '#2f5644'], light: '#7fa48a',
    leaf: ['#efbfd0', '#f5d3de', '#a9c98f', '#e6a9bf'], meadow: ['#a9c595', '#93b681', '#7ea771'], bits: ['#f4c1d1', '#fbe0e8'],
  },
  summer: {
    sky: ['#9cc9ec', '#cfe4f4', '#eef6fb'], sun: '#fffbe6', haze: '#e7f1f6',
    ranges: ['#a6bdd2', '#93afc4', '#7ea4a6', '#5f8f74', '#4a7d5d'], conifer: ['#2c5a40', '#204832'], light: '#5f9670',
    leaf: ['#4f8f5a', '#6aa565', '#3f7d4c', '#83b56f'], meadow: ['#8fbe76', '#78ad63', '#649c55'], bits: ['#fffbe0', '#ffffff'],
  },
  autumn: {
    sky: ['#e9d2bd', '#f1e2d2', '#f6ece2'], sun: '#fff1dc', haze: '#f2e9df',
    ranges: ['#c8b6b0', '#bba398', '#b0927d', '#9c7a5d', '#7f6448'], conifer: ['#3e4c3a', '#2f3b2c'], light: '#7a7a55',
    leaf: ['#d9874a', '#c8603a', '#e7b15a', '#b5523a'], meadow: ['#c9a477', '#b99063', '#a67c52'], bits: ['#d9773d', '#e9a64f'],
  },
};

const W = 900; const H = 1600;
const rng = (seed) => () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
const n = (v) => v.toFixed(1);

/** A natural ridgeline by midpoint displacement: 2^levels + 1 points across the picture. */
function ridgePoints(rand, y, amp, levels = 7, rough = 0.52) {
  let pts = [y + (rand() - 0.5) * amp, y + (rand() - 0.5) * amp];
  let scale = amp;
  for (let l = 0; l < levels; l += 1) {
    const next = [];
    for (let i = 0; i < pts.length - 1; i += 1) next.push(pts[i], (pts[i] + pts[i + 1]) / 2 + (rand() - 0.5) * scale);
    next.push(pts[pts.length - 1]);
    pts = next;
    scale *= rough;
  }
  return pts.map((py, i) => [(i / (pts.length - 1)) * W, py]);
}
const fillBelow = (pts) => `M${pts.map(([x, y]) => `${n(x)} ${n(y)}`).join('L')}L${W} ${H}L0 ${H}Z`;
const yAt = (pts, x) => pts[Math.min(pts.length - 1, Math.round((x / W) * (pts.length - 1)))][1];

/** A small conifer silhouette (base centre x, y). */
const spire = (x, y, h, w) => `M${n(x)} ${n(y - h)}L${n(x + w * 0.32)} ${n(y - h * 0.55)}L${n(x + w * 0.18)} ${n(y - h * 0.55)}L${n(x + w * 0.5)} ${n(y)}L${n(x - w * 0.5)} ${n(y)}L${n(x - w * 0.18)} ${n(y - h * 0.55)}L${n(x - w * 0.32)} ${n(y - h * 0.55)}Z`;

/** A treeline sitting on a ridge: mostly conifers, with the season's broadleaf trees mixed in nearer layers. */
function treeline(rand, pts, size, colour, p, broadleaf) {
  let dark = ''; let leaves = '';
  for (let x = -6; x < W + 6; x += size * (0.32 + rand() * 0.3)) {
    const y = yAt(pts, Math.max(0, Math.min(W, x))) + size * 0.25;
    const h = size * (0.7 + rand() * 0.6);
    if (broadleaf && rand() < broadleaf) {
      const c = p.leaf[Math.floor(rand() * p.leaf.length)];
      leaves += `<ellipse cx="${n(x)}" cy="${n(y - h * 0.45)}" rx="${n(h * 0.34)}" ry="${n(h * 0.48)}" fill="${c}"/>`;
    } else {
      dark += spire(x, y, h, h * 0.42);
    }
  }
  return `<path d="${dark}" fill="${colour}"/>${leaves}`;
}

/** One drooping skirt of boughs: an apex, then a jagged lower edge of bough tips. */
function skirt(rand, cx, y, half, drop) {
  const tips = Math.max(4, Math.round(half / 14));
  let d = `M${n(cx)} ${n(y - drop * 0.7)}L${n(cx - half)} ${n(y + drop * 0.35)}`;
  for (let i = 1; i <= tips * 2; i += 1) {
    const k = i / (tips * 2);
    const x = cx - half + half * 2 * k;
    const sag = Math.sin(Math.PI * k) * drop * 0.1;
    d += `L${n(x)} ${n(y + drop * 0.35 + sag + (i % 2 ? -drop * (0.12 + rand() * 0.12) : rand() * drop * 0.08))}`;
  }
  return `${d}Z`;
}

/** A tall framing conifer, partly cut off by the edge, built from overlapping drooping skirts. */
function conifer(rand, cx, top, height, width, p, flip) {
  let shade = ''; let lit = '';
  const tiers = 28;
  const side = flip ? -1 : 1;
  for (let i = 0; i < tiers; i += 1) {
    const t = i / (tiers - 1);
    const y = top + height * Math.pow(t, 0.95);
    const half = width * 0.5 * (0.06 + 0.94 * Math.pow(t, 0.75)) * (0.88 + rand() * 0.24);
    const drop = (height / tiers) * (1.15 + t * 0.35);
    shade += skirt(rand, cx, y, half, drop);
    lit += skirt(rand, cx + side * half * 0.28, y - drop * 0.12, half * 0.62, drop * 0.7);
  }
  return `<rect x="${n(cx - 6)}" y="${n(top + 60)}" width="12" height="${n(H - top)}" fill="${p.conifer[1]}"/>`
    + `<path d="${shade}" fill="url(#pine)"/><path d="${lit}" fill="${p.light}" opacity=".3"/>`;
}

function seasonSvg(season) {
  const p = PALETTES[season];
  const rand = rng({ spring: 11, summer: 23, autumn: 37 }[season]);
  const mistBand = (y, h, o) => `<rect x="0" y="${n(y)}" width="${W}" height="${n(h)}" fill="url(#mist)" opacity="${o}"/>`;
  const layers = [
    { y: 760, amp: 460, tree: 0, rough: 0.6 }, { y: 820, amp: 260, tree: 0 }, { y: 930, amp: 170, tree: 16, leaf: 0.15 },
    { y: 1030, amp: 120, tree: 24, leaf: 0.3 }, { y: 1130, amp: 90, tree: 34, leaf: 0.4 },
  ];
  let land = '';
  layers.forEach((l, i) => {
    const pts = ridgePoints(rand, l.y, l.amp, 7, l.rough);
    land += `<path d="${fillBelow(pts)}" fill="${p.ranges[i]}"/>`;
    if (l.tree) land += treeline(rand, pts, l.tree, p.ranges[Math.min(4, i + 1)], p, l.leaf);
    land += mistBand(l.y - 40, 170, 0.75 - i * 0.1);
  });
  const meadow = (y, a, c) => `<path d="M0 ${n(y)}C${n(W * 0.3)} ${n(y - a)} ${n(W * 0.62)} ${n(y + a * 0.6)} ${W} ${n(y - a * 0.3)}L${W} ${H}L0 ${H}Z" fill="${c}"/>`;
  let bits = '';
  for (let i = 0; i < 38; i += 1) {
    const x = rand() * W; const y = 260 + rand() * 1250; const s = 2.6 + rand() * 4.2; const r = Math.round(rand() * 180);
    if (season === 'summer') bits += `<circle cx="${n(x)}" cy="${n(y)}" r="${n(s * 0.4)}" fill="${p.bits[i % 2]}" opacity="${n(0.3 + rand() * 0.4)}"/>`;
    else if (season === 'spring') bits += `<ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(s)}" ry="${n(s * 0.55)}" transform="rotate(${r} ${n(x)} ${n(y)})" fill="${p.bits[i % 2]}" opacity="${n(0.6 + rand() * 0.35)}"/>`;
    else bits += `<path d="M${n(x)} ${n(y - s * 1.2)}L${n(x + s * 0.7)} ${n(y)}L${n(x)} ${n(y + s * 1.2)}L${n(x - s * 0.7)} ${n(y)}Z" transform="rotate(${r} ${n(x)} ${n(y)})" fill="${p.bits[i % 2]}" opacity="${n(0.6 + rand() * 0.35)}"/>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice">`
    + `<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.sky[0]}"/><stop offset=".45" stop-color="${p.sky[1]}"/><stop offset="1" stop-color="${p.sky[2]}"/></linearGradient>`
    + `<radialGradient id="sun" cx=".66" cy=".33" r=".5"><stop offset="0" stop-color="${p.sun}" stop-opacity=".95"/><stop offset=".22" stop-color="${p.sun}" stop-opacity=".5"/><stop offset="1" stop-color="${p.sun}" stop-opacity="0"/></radialGradient>`
    + `<linearGradient id="mist" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.haze}" stop-opacity="0"/><stop offset=".6" stop-color="${p.haze}" stop-opacity=".9"/><stop offset="1" stop-color="${p.haze}" stop-opacity="0"/></linearGradient>`
    + `<linearGradient id="pine" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="${H}"><stop offset="0" stop-color="${p.light}"/><stop offset=".55" stop-color="${p.conifer[0]}"/><stop offset="1" stop-color="${p.conifer[1]}"/></linearGradient>`
    + `<linearGradient id="ground" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".22"/><stop offset=".3" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>`
    + `<rect width="${W}" height="${H}" fill="url(#sky)"/><rect width="${W}" height="${H}" fill="url(#sun)"/>`
    + `<g fill="#fff" opacity=".4"><ellipse cx="200" cy="330" rx="190" ry="18"/><ellipse cx="300" cy="316" rx="110" ry="14"/><ellipse cx="660" cy="470" rx="210" ry="16"/></g>`
    + land
    + meadow(1250, 60, p.meadow[0]) + meadow(1350, 50, p.meadow[1]) + meadow(1470, 40, p.meadow[2])
    + `<rect y="1200" width="${W}" height="400" fill="url(#ground)"/>`
    + mistBand(1180, 160, 0.35)
    + conifer(rand, 20, 40, 1480, 440, p, false) + conifer(rand, 895, 190, 1360, 380, p, true)
    + bits
    + `</svg>`;
}

const cache = new Map();
/** A data URL for a spring, summer or autumn scene. */
export function seasonSceneUrl(season) {
  if (!cache.has(season)) cache.set(season, `data:image/svg+xml;charset=utf-8,${encodeURIComponent(seasonSvg(season))}`);
  return cache.get(season);
}

/** The drawn scenes as scenery entries (Settings shows them beside the winter scenes). */
export const SEASON_SCENES = ['spring', 'summer', 'autumn'].map(season => ({
  id: sceneIdFor(season), season, name: season[0].toUpperCase() + season.slice(1),
  get src() { return seasonSceneUrl(season); }, get thumb() { return seasonSceneUrl(season); },
}));
