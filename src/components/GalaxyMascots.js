import React, { useEffect, useRef, useState } from 'react';
import { PLAN_LABELS } from '../lib/planAccess';
import { usePlan } from '../lib/PlanContext';
import { GLYPHS } from '../lib/homeHero';
import { galaxySigns as stars } from '../lib/mascotTheme';
import { runWeather } from '../lib/mascotWeather';
import { canAnimate } from '../lib/motion';
import { t as tr } from '../lib/i18n';
import Icon from './Icon';
import PiscesKoi from './PiscesKoi';
import { BonnetShapes, useChristmasBonnet } from './ChristmasBonnet';
import './GalaxyMascots.css';
import './MascotTheme.css';
import angryA from '../assets/galaxy-zodiac/galaxy-angry-a.webp';
import angryB from '../assets/galaxy-zodiac/galaxy-angry-b.webp';
import angryC from '../assets/galaxy-zodiac/galaxy-angry-c.webp';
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

const sprites = { aries, taurus, gemini, cancer, leo, virgo, libra, scorpio, sagittarius, capricorn, aquarius, pisces };
const flushed = {
  scorpio: [angryA,0], pisces: [angryA,1], leo: [angryA,2], virgo: [angryA,3],
  aries: [angryB,0], taurus: [angryB,1], gemini: [angryB,2], cancer: [angryB,3],
  libra: [angryC,0], sagittarius: [angryC,1], capricorn: [angryC,2], aquarius: [angryC,3],
};
const poses = ['calm', 'happy', 'concerned', 'surprised', 'sit', 'jump', 'angry'];
const captions = ['Calm', 'Happy', 'Concerned', 'Surprised', 'Sitting', 'Jump', 'Angry'];
// Per-sign crown and hair anchors in percent of a single sprite, measured at
// the brim. Offset the accessory to leave the eyes and signature details clear.
const outfitPins = {
  aries: [55, 21, 30, 7], taurus: [53, 21, 30, 6], gemini: [66, 22, 27, 14],
  cancer: [34, 23, 29, -13], leo: [63, 21, 29, 14], virgo: [65, 21, 29, 14],
  libra: [37, 22, 28, -12], scorpio: [35, 23, 31, -16], sagittarius: [62, 22, 30, 14],
  capricorn: [36, 21, 28, -13], aquarius: [64, 21, 28, 12], pisces: [34, 23, 27, -14],
};
function Outfit({ id, pose }) {
  const active = useChristmasBonnet();
  if (!active || !outfitPins[id]) return null;
  const [x, y, width, tilt] = outfitPins[id];
  const brim = y + (pose === 'sit' ? 4 : pose === 'jump' && id !== 'aquarius' ? 2 : 0);
  return <svg className="gx-costume" viewBox="0 0 100 100" aria-hidden="true" focusable="false">
    <BonnetShapes positions={[[x, brim, width, tilt]]} />
  </svg>;
}

// Each state is a separate drawing. Swapping a pose reuses the same local image.
export function GalaxyPortrait({ sign, pose }) {
  const angry = pose === 'angry';
  const [sheet, frame] = angry ? flushed[sign.id] : [sprites[sign.id], Math.max(0, poses.indexOf(pose))];
  const columns = angry ? 2 : 3;
  // A first visit offline may not have this optional sheet yet. Keep the
  // mascot control visible and retry on connectivity restoration.
  const [missing, setMissing] = useState(null);
  useEffect(() => {
    if (!missing) return undefined;
    const retry = () => setMissing(null);
    window.addEventListener('online', retry);
    return () => window.removeEventListener('online', retry);
  }, [missing]);
  return <span aria-hidden="true" className="gx-portrait" data-expression={pose}>
    <span className="gx-drawing">
      {missing === sheet ? <Glyph sign={sign}/> : <img key={sheet} src={sheet} draggable="false" alt=""
        onError={() => setMissing(sheet)} style={{ width: columns * 100 + '%',
          left: -(frame % columns) * 100 + '%', top: frame < columns ? 0 : '-100%' }} />}
    </span>
    {missing !== sheet && <Outfit id={sign.id} pose={pose} />}
    {sign.id === 'pisces' && missing !== sheet && <PiscesKoi />}
  </span>;
}

function Glyph({ sign }) {
  return <svg viewBox="0 0 20 20" aria-hidden="true" width="22" height="22" fill="none"
    stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
    <path d={GLYPHS[sign.id]} />
  </svg>;
}

function Constellation({ sign }) {
  return <svg className="gx-stars" viewBox="0 0 110 80" aria-hidden="true">
    {sign.lines.map(([a, b], i) => <line key={i} x1={sign.stars[a][0]*100+5} y1={sign.stars[a][1]*70+5}
      x2={sign.stars[b][0]*100+5} y2={sign.stars[b][1]*70+5} stroke="#b7dfff" strokeOpacity=".7" strokeWidth=".8"/>)}
    {sign.stars.map(([x,y], i) => <g key={i} transform={'translate(' + (x*100+5) + ' ' + (y*70+5) + ')'}>
      <circle r={i%3 === 0 ? 5 : 3.5} fill={i%2 ? '#ff76ec' : '#65d8ff'} opacity=".42"/>
      <path d="M0 -5Q.4 -.5 4 0Q.4 .5 0 5Q-.4 .5 -4 0Q-.4 -.5 0 -5" fill="white"/>
    </g>)}
  </svg>;
}

// An inert sibling of the screen keeps every touch target and the scroll height unchanged.
function Weather({ effect, paused }) {
  const ref = useRef(null);
  const motion = useMotionAllowed();
  useEffect(() => {
    if (paused || !motion) return undefined;
    return runWeather(ref.current, effect);
  }, [motion, paused, effect]);
  return <canvas className="gx-weather" ref={ref} aria-hidden="true"/>;
}

export function MascotAtmosphere({ scene, paused = false }) {
  if (!scene) return null;
  return <div className="gx-atmosphere" aria-hidden="true">
    <Constellation sign={scene} />
    <Weather effect={scene.effect} paused={paused} />
  </div>;
}

function useMotionAllowed() {
  const [allowed, setAllowed] = useState(canAnimate);
  useEffect(() => {
    const preference = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setAllowed(canAnimate() && !document.hidden);
    const changes = new MutationObserver(update);
    changes.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    preference?.addEventListener?.('change', update);
    document.addEventListener('visibilitychange', update);
    update();
    return () => {
      preference?.removeEventListener?.('change', update);
      document.removeEventListener('visibilitychange', update);
      changes.disconnect();
    };
  }, []);
  return allowed;
}

// All coordinates are relative to the playable width, excluding the character
// and buttons. No moving element can become the actual touch target.
export function GalaxyCompanion({ sign, expression, onChange, changeRef, paused = false, onPause, suspended = false }) {
  const { can } = usePlan();
  const [controls, setControls] = useState(false);
  const orbit = useRef(null);
  const [action, setAction] = useState(null);
  const [destination, setDestination] = useState(.5);
  const track = useRef(null);
  const autoStep = useRef(0);
  const motion = useMotionAllowed();
  const active = motion && !paused && !suspended;
  const [pose, setPose] = useState(expression);

  useEffect(() => {
    setAction(null);
    setPose(expression);
  }, [expression, sign.id, active]);

  useEffect(() => {
    if (!controls) return undefined;
    const outside = event => { if (!orbit.current?.contains(event.target)) setControls(false); };
    const hide = setTimeout(() => {
      if (!orbit.current?.querySelector('.gx-tools:focus-within')) setControls(false);
    }, 5800);
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    return () => { clearTimeout(hide); document.removeEventListener('pointerdown', outside); document.removeEventListener('focusin', outside); };
  }, [controls]);

  useEffect(() => {
    if (!active || action || controls || expression === 'concerned' || expression === 'angry') return undefined;
    // Long quiet intervals. A budget warning always returns after play.
    const timer = setTimeout(() => {
      const step = autoStep.current++ % 4;
      setAction({ x: [.74, .52, .08, .36][step], rest: step % 2 === 0, idle: true });
    }, 7500 + (sign.stars.length % 4) * 700);
    return () => clearTimeout(timer);
  }, [active, action, controls, expression, sign]);

  useEffect(() => {
    if (!action) { setPose(expression); return undefined; }
    const timers = [];
    const at = (ms, fn) => timers.push(setTimeout(fn, ms));
    setPose('surprised');
    if (active) {
      at(170, () => { setDestination(action.x); setPose('jump'); });
      at(715, () => setPose('happy'));
      at(1520, () => setPose(action.rest ? 'sit' : expression));
    } else {
      at(500, () => setPose('happy'));
    }
    at(active && action.rest ? 4300 : 2000, () => { setAction(null); setPose(expression); });
    return () => timers.forEach(clearTimeout);
  }, [active, action, expression]);

  if (!can('premiumMascots')) return null;
  function play(event) {
    if (!can('premiumMascots')) return;
    const {left, width} = track.current.getBoundingClientRect();
    const pointer = event.detail && width;
    const x = pointer ? (event.clientX < left + width / 2 ? 0 : 1) : destination < .5 ? 1 : 0;
    setAction({ x: Math.abs(x - destination) < .25 ? 1 - x : x, rest: true });
    setControls(true);
  }

  function dismiss() {
    setControls(false);
    changeRef?.current?.focus({ preventScroll: true });
  }

  return <div className="gx-orbit" data-moving={active} ref={orbit}
    onKeyDown={event => { if (event.key === 'Escape') dismiss(); }}>
    <button type="button" className="gx-play" ref={changeRef} onClick={play} aria-expanded={controls}
      aria-label={tr('Play with {name}', { name: tr(sign.name) }) + ' · ' + tr(captions[poses.indexOf(pose)])}>
      <span className="gx-track" ref={track} aria-hidden="true">
        <span className="gx-travel" style={{ transform: 'translateX(' + (destination*100) + '%)' }}>
          <span className="gx-perch" data-pose={pose}>
            <GalaxyPortrait sign={sign} pose={pose} />
            {pose === 'happy' && action && <Particles />}
          </span>
        </span>
      </span>
    </button>
    {controls && <div className="gx-tools">
      <button type="button" className="gx-change" onClick={() => { dismiss(); onChange(); }}
        aria-haspopup="dialog" aria-label={tr('Change {name} mascot', { name: tr(sign.name) })}>
        <Icon name="edit" size={19}/><span>{tr('Change mascot')}</span>
      </button>
      {motion && <button type="button" className="gx-pause" onClick={() => onPause(!paused)}
        aria-label={paused ? tr('Play animation') : tr('Pause animation')}>
        <Icon name={paused ? 'play' : 'pause'} size={17} />
      </button>}
    </div>}
  </div>;
}

export function Particles() {
  return <span className="gx-sparks" aria-hidden="true"><i/><i/><i/><i/><i/><i/></span>;
}

export function GalaxyCollection({ equipped, onApply, onCancel, onOpenPlans, paused = false }) {
  const { can } = usePlan();
  const [sign, setSign] = useState(equipped || stars[0]);
  const [pose, setPose] = useState('calm');
  const motion = useMotionAllowed();
  const allowed = can('premiumMascots');
  const current = sign === equipped;
  return <div className="gx-picker">
    <figure className={'gx-stage habitat-' + sign.effect} data-moving={motion && !paused}>
      <Constellation sign={sign} />
      <Weather effect={sign.effect} paused={paused} />
      <span className="gx-preview" data-pose={pose}>
        <GalaxyPortrait key={sign.id} sign={sign} pose={pose}/>
      </span>
      <figcaption aria-live="polite">
        <Glyph sign={sign}/><strong>{tr(sign.name)}</strong>
        <span>{PLAN_LABELS.pro_plus}</span>
      </figcaption>
    </figure>
    <div className="gx-poses" role="group" aria-label={tr('Expressions')}>
      {['calm', 'happy', 'sit', 'jump', 'concerned', 'surprised', 'angry'].map(value => <button type="button" key={value} data-face={value} aria-pressed={value === pose}
        onClick={() => setPose(value)}>{tr(captions[poses.indexOf(value)])}</button>)}
    </div>
    <div className="gx-grid" role="group" aria-label={tr('Galaxy Zodiac')}>
      {stars.map(item => <button type="button" key={item.id} data-galaxy-sign={item.id}
        aria-pressed={item === sign} onClick={() => setSign(item)}>
        <GalaxyPortrait sign={item} pose="calm"/>
        <span>{tr(item.name)}</span>
        {item === equipped ? <Icon name="check" size={14}/> : !allowed && <Icon name="lock" size={12}/>}
      </button>)}
    </div>
    <div className="sheet-actions gx-actions">
      <button type="button" className="secondary-button" onClick={onCancel}>{tr('Cancel')}</button>
      {allowed ? <button type="button" className="primary-button" disabled={current}
        onClick={() => can('premiumMascots') ? onApply(sign.style) : onOpenPlans()}>{tr(current ? 'Current' : 'Use mascot')}</button>
        : <button type="button" className="primary-button" onClick={onOpenPlans}><Icon name="lock" size={16}/>{tr('View plans')}</button>}
    </div>
  </div>;
}
