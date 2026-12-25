import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { GLYPHS } from '../lib/homeHero';
import { canAnimate } from '../lib/motion';
import { sprites } from '../lib/galaxyCast';
import PiscesKoi from './PiscesKoi';
import { BonnetShapes, useZodiacCostume } from './ChristmasBonnet';
import angryA from '../assets/galaxy-zodiac/galaxy-angry-a.webp';
import angryB from '../assets/galaxy-zodiac/galaxy-angry-b.webp';
import angryC from '../assets/galaxy-zodiac/galaxy-angry-c.webp';

const flushed = {
  scorpio: [angryA,0], pisces: [angryA,1], leo: [angryA,2], virgo: [angryA,3],
  aries: [angryB,0], taurus: [angryB,1], gemini: [angryB,2], cancer: [angryB,3],
  libra: [angryC,0], sagittarius: [angryC,1], capricorn: [angryC,2], aquarius: [angryC,3],
};
const FADE_MS = 160;
/** The seven still expressions. Running is not a drawing: GalaxyPerformance.js moves the layers. */
export const poses = ['calm', 'happy', 'concerned', 'surprised', 'sit', 'jump', 'angry'];
// Per-sign crown and hair anchors in percent of a single sprite, measured at
// the brim. Offset the accessory to leave the eyes and signature details clear.
const outfitPins = {
  aries: [55, 21, 30, 7], taurus: [53, 21, 30, 6], gemini: [66, 22, 27, 14],
  cancer: [34, 23, 29, -13], leo: [63, 21, 29, 14], virgo: [65, 21, 29, 14],
  libra: [37, 22, 28, -12], scorpio: [35, 23, 31, -16], sagittarius: [62, 22, 30, 14],
  capricorn: [36, 21, 28, -13], aquarius: [64, 21, 28, 12], pisces: [34, 23, 27, -14],
};
const lowerBrim = (id, pose) => pose === 'sit' ? 4 : pose === 'jump' && id !== 'aquarius' ? 2 : 0;

export function Outfit({ id, pose }) {
  const active = useZodiacCostume();
  if (!active || !outfitPins[id]) return null;
  const [x, y, width, tilt] = outfitPins[id];
  return <svg className="gx-costume" viewBox="0 0 100 100" aria-hidden="true" focusable="false">
    <BonnetShapes positions={[[x, y + lowerBrim(id, pose), width, tilt]]} />
  </svg>;
}

export function Glyph({ sign }) {
  return <svg viewBox="0 0 20 20" aria-hidden="true" width="22" height="22" fill="none"
    stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
    <path d={GLYPHS[sign.id]} />
  </svg>;
}

/** The pose that is being left, for as long as it fades out over the new one. */
function useLeaving(pose, soft) {
  const last = useRef(pose);
  const [leaving, setLeaving] = useState(null);
  useLayoutEffect(() => {
    const before = last.current;
    last.current = pose;
    if (!soft || before === pose || !canAnimate()) { setLeaving(null); return undefined; }
    setLeaving(before);
    const timer = setTimeout(() => setLeaving(null), FADE_MS);
    return () => clearTimeout(timer);
  }, [pose, soft]);
  return leaving;
}

const sheetOf = (id, pose) => pose === 'angry' ? flushed[id][0] : sprites[id];

// Each state is a separate drawing. Swapping a pose reuses the same local image.
function Drawing({ sign, pose, missing, onMissing }) {
  const { id } = sign;
  const sheet = sheetOf(id, pose);
  const angry = pose === 'angry';
  const frame = angry ? flushed[id][1] : Math.max(0, poses.indexOf(pose));
  const columns = angry ? 2 : 3;
  return <>
    <span className="gx-drawing">
      {missing === sheet ? <Glyph sign={sign}/> : <img key={sheet} src={sheet} draggable="false" alt=""
        onError={() => onMissing(sheet)} style={{ width: columns * 100 + '%',
          left: -(frame % columns) * 100 + '%', top: frame < columns ? 0 : '-100%' }} />}
    </span>
    {missing !== sheet && <Outfit id={id} pose={pose} />}
  </>;
}

/** `soft` lets one pose fade into the next. `bare` leaves out the companions that swim around a character. */
export function GalaxyPortrait({ sign, pose, soft = false, bare = false }) {
  // A first visit offline may not have this optional sheet yet. Keep the
  // mascot control visible and retry on connectivity restoration.
  const [missing, setMissing] = useState(null);
  useEffect(() => {
    if (!missing) return undefined;
    const retry = () => setMissing(null);
    window.addEventListener('online', retry);
    return () => window.removeEventListener('online', retry);
  }, [missing]);
  const leaving = useLeaving(pose, soft);
  return <span aria-hidden="true" className="gx-portrait" data-expression={pose}>
    <Drawing sign={sign} pose={pose} missing={missing} onMissing={setMissing} />
    {leaving && leaving !== pose && <span className="gx-leaving" key={leaving}>
      <Drawing sign={sign} pose={leaving} missing={missing} onMissing={setMissing} />
    </span>}
    {sign.id === 'pisces' && !bare && missing !== sheetOf(sign.id, pose) && <PiscesKoi />}
  </span>;
}
