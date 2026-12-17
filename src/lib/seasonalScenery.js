/*
 * The four original landscapes share a horizon, a quiet sky and a lake. Manual snow and photos are separate.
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

export const WINTER_SCENE = 'season-winter';
export const sceneIdFor = (season) => (season === 'winter' ? WINTER_SCENE : `season-${season}`);

/** Seasonal backgrounds are on unless the person turned them off, or picked a background before this existed. */
export const seasonalOn = (prefs) => (typeof prefs.seasonalScenery === 'boolean' ? prefs.seasonalScenery : !prefs.scenery);

/** The scenery id to paint: the season's scene when seasonal backgrounds are on, else the person's own choice. */
export function effectiveScenery(prefs, date = new Date()) {
  return seasonalOn(prefs) ? sceneIdFor(seasonFor(date, prefs.country)) : prefs.scenery || '';
}

// Dawn, first bloom, high summer and copper dusk. Keep light behind the
// controls diffuse. Concentrate the small highlights along the waterline.
const palettes = {
  winter: { sky: '#344e87', air: '#95cbe3', horizon: '#ffdfcd', far: '#788caf', ridge: '#516d9a', shore: '#223c63', water: '#6e9bbd', leaf: '#d4edf9' },
  spring: { sky: '#a59acc', air: '#f7cdd5', horizon: '#fff4d9', far: '#b797b6', ridge: '#817699', shore: '#424369', water: '#80b2bc', leaf: '#ffafc1' },
  summer: { sky: '#236994', air: '#76d2d2', horizon: '#fff1c0', far: '#5badb1', ridge: '#358895', shore: '#114859', water: '#25a8ae', leaf: '#84cc9c' },
  autumn: { sky: '#704568', air: '#f39673', horizon: '#ffdf9d', far: '#bf725d', ridge: '#844755', shore: '#452d4c', water: '#b06756', leaf: '#ffad50' },
};

function gradient(id, colors) {
  return `<linearGradient id="${id}" x2="0" y2="1">${colors.map((color, i) =>
    `<stop offset="${i / (colors.length - 1)}" stop-color="${color}"/>`).join('')}</linearGradient>`;
}

// A single still image per season, with no filters, external resources or animation.
function seasonSvg(season) {
  const p = palettes[season];
  const winter = season === 'winter';
  const light = winter ? '#f3fbff' : '#fff8dc';
  const grove = [[0,170],[33,204],[57,122],[86,142],[102,98],[132,109],[158,73],[177,85],[208,47],[226,51],[251,28]]
    .map(([x,h]) => `<path transform="translate(${x} ${Math.round(x * .17)}) scale(${h/100})" d="M0 -100L-11 -60L-6 -63L-17 -32L-10 -35L-24 0H24L10 -35L17 -32L6 -63L11 -60Z"/>`).join('');
  const shimmer = Array.from({ length: 22 }, (_, i) => {
    const x = 560 + Math.round(Math.sin(19 * i + 1) * (i * 3 + 12));
    const w = 10 + (i * 23) % 73;
    return `M${x - (w >> 1)} ${738 + i * (4 + i)}q${w >> 1} -3 ${w} 0q-${w >> 1} 4 -${w} 0Z`;
  }).join('');
  const flecks = Array.from({ length: winter ? 28 : 12 }, (_, i) => {
    const x = (i * 353 + 76) % 900;
    const y = (i * 193 + 97) % 470;
    return winter ? `<circle cx="${x}" cy="${y}" r="${1 + i % 3}"/>`
      : `<path transform="translate(${x} ${y}) rotate(${i * 77})" d="M0 0Q6 -8 16 -5Q10 5 0 0"/>`;
  }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="1400" viewBox="0 0 900 1400">
    <defs>
      ${gradient('sky', [p.sky,p.air,p.horizon])}
      ${gradient('lake', [p.horizon,p.water,p.shore])}
      ${gradient('mist', [p.ridge,p.air])}
      <radialGradient id="halo"><stop stop-color="${light}"/><stop offset=".38" stop-color="${light}" stop-opacity=".45"/><stop offset="1" stop-color="${light}" stop-opacity="0"/></radialGradient>
    </defs>
    <path fill="url(#sky)" d="M0 0H900V740H0Z"/>
    <g fill="${p.leaf}" opacity=".76">${flecks}</g>
    <circle fill="url(#halo)" cx="560" cy="508" r="355"/>
    <circle fill="${light}" cx="560" cy="508" r="58"/>
    <path fill="${light}" opacity=".4" d="M0 295Q95 280 185 319T473 355Q325 373 164 337T0 330ZM900 389Q838 388 746 409T386 461Q622 465 761 428T900 420Z"/>
    <path fill="${p.far}" opacity=".68" d="M0 561L121 478L164 508L183 496L316 565L419 517L498 571L536 550L623 602L793 456L900 527V740H0Z"/>
    <path fill="url(#mist)" d="M0 593L112 554L227 423L265 437L313 504L346 515L387 567L458 612L575 651L686 595L757 587L900 508V740H0Z"/>
    <path fill="${light}" opacity="${winter ? .9 : .58}" d="M112 554L227 423L265 437L313 504L254 461L263 494L219 452L186 503L191 479Z"/>
    <path fill="${p.horizon}" opacity=".38" d="M0 574C374 677 581 624 900 579V737H0Z"/>
    <path fill="${p.ridge}" d="M0 457C160 564 175 621 320 650S475 707 620 712L900 589V740H0Z"/>
    <path fill="${p.shore}" opacity=".76" d="M900 520C783 614 789 651 610 684Q560 694 460 732H900Z"/>
    <path fill="url(#lake)" d="M0 731H900V1400H0Z"/>
    <path fill="${light}" opacity=".76" d="${shimmer}"/>
    <g fill="${p.shore}">
      <g transform="translate(0 703)">${grove}</g>
      <g transform="translate(900 704) scale(-.78 .78)">${grove}</g>
      <path d="M0 686Q150 703 280 749L425 770H0ZM900 681L702 733L623 746H900Z"/>
      <path opacity=".25" d="M0 770H425L289 786L323 794L153 811L185 825L0 901ZM900 746H623L757 761L681 769L900 826Z"/>
      <path d="M0 924Q147 998 308 1012L478 1050L0 1096ZM900 1050Q721 1101 630 1157T0 1266V1400H900Z"/>
    </g>
    <path fill="${p.leaf}" opacity=".83" d="M0 882Q78 915 120 974Q204 955 303 1012L416 1037L0 980ZM900 1010Q791 1012 716 1116L589 1174L900 1070Z"/>
  </svg>`;
}

const cache = new Map();
export function seasonSceneUrl(season) {
  if (!SEASONS.includes(season)) return '';
  if (!cache.has(season)) cache.set(season, `data:image/svg+xml;charset=utf-8,${encodeURIComponent(seasonSvg(season))}`);
  return cache.get(season);
}

export const SEASON_SCENES = SEASONS.map(season => ({
  id: sceneIdFor(season), season, name: season[0].toUpperCase() + season.slice(1),
  get src() { return seasonSceneUrl(season); }, get thumb() { return seasonSceneUrl(season); },
}));
