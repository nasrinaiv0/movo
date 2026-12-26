import React, { useId, useState } from 'react';

/* Original paths and tones remain available for QR codes, owner palettes and offline fallback. */
export const LOGO_TONES = {
  color: { light: '#3dba78', mid: '#10a866', dark: '#0b7a54' },
  mono: { light: '#8a8a8a', mid: '#555559', dark: '#2b2b2e' },
  white: { light: '#ffffff', mid: '#e9e9ec', dark: '#d4d4d8' },
  // Plan and badge tiers (2026-11-09): Free is the green mark, the free month is white, Pro is gold, Pro+ platinum.
  bronze: { light: '#efbd8f', mid: '#cd8a52', dark: '#8f5729' },
  silver: { light: '#f2f4f7', mid: '#bcc4ce', dark: '#7f8996' },
  gold: { light: '#f8dc8c', mid: '#e3b04a', dark: '#a87618' },
  // Platinum (owner, 2026-12-23): white metal with one cool sheen, ice blue to a hint of violet. The earlier rose, aqua,
  // champagne and lilac mix turned olive and brown on the dark half. The same colours are in launcher-icons.py. The flat
  // tones are the fallback; the mark itself is drawn with the gradients in `metal`, the only tone that uses gradients.
  platinum: { light: '#f7fbff', mid: '#cfdbee', dark: '#7a90ba',
    metal: {
      light: ['#ffffff', '#f4faff', '#dff0ff'],
      mid: ['#dfeaf6', '#cbdcf0', '#cad2ee', '#d9d8f0'],
      dark: ['#7da2bf', '#7593bd', '#7a88b9', '#8a88b6'],
    } },
};

export const MARK_VIEWBOX = '0 0 120 104';
/* Wallet body (dark), a V-notched flap whose two halves form the "M" (light | mid), and a clasp (mid + light dot). */
export const MARK_PATHS = {
  body: 'M26 10H94Q116 10 116 32V78Q116 100 94 100H26Q4 100 4 78V32Q4 10 26 10Z',
  flapLeft: 'M4 32Q4 10 26 10H34L60 46V56H10Q4 56 4 50Z',
  flapRight: 'M60 46L86 10H94Q116 10 116 32V50Q116 56 110 56H60Z',
  clasp: 'M92 64H108Q120 64 120 76Q120 88 108 88H92Q80 88 80 76Q80 64 92 64Z',
};

const MetalGradients = ({ metal, uid }) => <defs>{['light', 'mid', 'dark'].map(key => <linearGradient key={key} id={`mm-${key}-${uid}`} x1="0" y1="0" x2="1" y2="1">
  {metal[key].map((color, i) => <stop key={i} offset={`${(i / (metal[key].length - 1)) * 100}%`} stopColor={color} />)}
</linearGradient>)}</defs>;

/** The launch and session logo: whole green, black and platinum marks, shown one at a time. The first frame draws
 *  the same three groups, and its styles (public/index.html) decide which one is visible. */
export const LOADING_TONES = ['color', 'mono', 'platinum'];
export function LoadingMark({ size = 92 }) {
  const uid = useId().replace(/:/g, '');
  return <svg className="movo-mark loading-mark" width={size} height={Math.round(size * 104 / 120)} viewBox={MARK_VIEWBOX} aria-hidden="true">
    <MetalGradients metal={LOGO_TONES.platinum.metal} uid={uid} />
    {LOADING_TONES.map(tone => {
      const t = LOGO_TONES[tone];
      const paint = key => (t.metal ? `url(#mm-${key}-${uid})` : t[key]);
      return <g key={tone} className={`lm lm-${tone}`}>
        <path d={MARK_PATHS.body} fill={paint('dark')} />
        <path d={MARK_PATHS.flapLeft} fill={paint('light')} />
        <path d={MARK_PATHS.flapRight} fill={paint('mid')} />
        <path d={MARK_PATHS.clasp} fill={paint('mid')} />
        <circle cx="94" cy="76" r="5" fill={paint('light')} />
      </g>;
    })}
  </svg>;
}

export function MovoMark({ size = 40, tone = 'color', className = '', title, animatePalette = false }) {
  const token = Object.hasOwn(LOGO_TONES, tone) ? tone : 'color';
  const t = LOGO_TONES[token];
  const [failed, setFailed] = useState(null);
  // The 512px exports have padding around the wallet. Map its ink bounds
  // (95,127)–(428,385) to the original logo coordinates, including the clasp.
  const showArtwork = failed !== token;
  const uid = useId().replace(/:/g, '');
  const metal = t.metal;
  const paint = key => (metal ? `url(#mm-${key}-${uid})` : t[key]);
  return <svg className={`movo-mark${metal ? ' is-metal' : ''} ${className}`.trim()} width={size} height={Math.round(size * 104 / 120)} viewBox={MARK_VIEWBOX} data-depth={showArtwork ? 'shadow' : undefined} role={title ? 'img' : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
    {showArtwork && <image href={(process.env.PUBLIC_URL || '') + '/shadow/' + token + '-mark.png'}
      x="-29" y="-34" width="178" height="178" onError={() => setFailed(token)} />}
    {(!showArtwork || animatePalette) && <>
      {metal && <MetalGradients metal={metal} uid={uid} />}
      <g className={showArtwork ? 'mv-wallet-palette' : undefined}>
      <path className="mm-dark" d={MARK_PATHS.body} fill={paint('dark')} data-tone={t.dark} />
      <path className="mm-light" d={MARK_PATHS.flapLeft} fill={paint('light')} data-tone={t.light} />
      <path className="mm-mid" d={MARK_PATHS.flapRight} fill={paint('mid')} data-tone={t.mid} />
      <path className="mm-mid" d={MARK_PATHS.clasp} fill={paint('mid')} data-tone={t.mid} />
      <circle className="mm-light" cx="94" cy="76" r="5" fill={paint('light')} data-tone={t.light} />
      </g>
    </>}
  </svg>;
}
