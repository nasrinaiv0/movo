import React, { useEffect, useRef, useState } from 'react';
import { PLAN_LABELS } from '../lib/planAccess';
import { usePlan } from '../lib/PlanContext';
import { galaxySigns as stars } from '../lib/mascotTheme';
import { runWeather } from '../lib/mascotWeather';
import { canAnimate } from '../lib/motion';
import { t as tr } from '../lib/i18n';
import Icon from './Icon';
import GalaxyChase from './GalaxyChase';
import GalaxyPerformance, { useGalaxyCast } from './GalaxyPerformance';
import { GalaxyPortrait, Glyph } from './GalaxyPortrait';
import MascotBubble from './MascotBubble';
import './GalaxyMascots.css';
import './MascotTheme.css';

const captions = { calm: 'Calm', happy: 'Happy', concerned: 'Concerned', surprised: 'Surprised', sit: 'Sitting', jump: 'Jump', angry: 'Angry', run: 'Run' };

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

// A hop, in milliseconds from the start: [when, pose, how far along its track].
const HOP = [[0, 'surprised'], [170, 'jump', 'x'], [715, 'happy'], [1520, 'rest']];
// After the chase it is still happy for a moment, then it rests.
const CAUGHT = [[0, 'happy'], [900, 'rest']];
const HOPS = [.74, .52, .08, .36];

// All coordinates are relative to the playable width, excluding the character
// and buttons. No moving element can become the actual touch target.
export function GalaxyCompanion({ sign, expression, message, onChange, changeRef, paused = false, suspended = false }) {
  const { can } = usePlan();
  const [bubble, setBubble] = useState(false);
  const orbit = useRef(null);
  const [action, setAction] = useState(null);
  const [destination, setDestination] = useState(.5);
  const [performing, setPerforming] = useState(false);
  const track = useRef(null);
  const autoStep = useRef(0);
  const motion = useMotionAllowed();
  const active = motion && !paused && !suspended;
  const allowed = can('premiumMascots');
  const canRun = useGalaxyCast(sign, active && allowed);
  const [pose, setPose] = useState(expression);

  useEffect(() => {
    setAction(null);
    setPose(expression);
  }, [expression, sign.id, active]);

  useEffect(() => {
    if (!bubble) return undefined;
    const outside = event => { if (!orbit.current?.contains(event.target)) setBubble(false); };
    const hide = setTimeout(() => {
      if (!orbit.current?.querySelector('.ram-bubble:focus-within')) setBubble(false);
    }, 5800);
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    return () => { clearTimeout(hide); document.removeEventListener('pointerdown', outside); document.removeEventListener('focusin', outside); };
  }, [bubble]);

  useEffect(() => {
    if (!active || action || bubble || expression === 'concerned' || expression === 'angry') return undefined;
    // Long quiet intervals. A budget warning always returns after play.
    const timer = setTimeout(() => {
      const step = autoStep.current++;
      setAction({ x: HOPS[step % 4], rest: step % 2 === 0, chase: canRun && step % 4 === 0 });
    }, 7500 + (sign.stars.length % 4) * 700);
    return () => clearTimeout(timer);
  }, [active, action, bubble, canRun, expression, sign]);

  useEffect(() => {
    if (!action) { setPose(expression); return undefined; }
    const timers = [];
    const at = (ms, fn) => ms ? timers.push(setTimeout(fn, ms)) : fn();
    if (!active) {
      setPose('surprised');
      at(500, () => setPose('happy'));
      at(2000, () => setAction(null));
      return () => timers.forEach(clearTimeout);
    }
    // The engine tells when the chase is over. Behind it the still drawing already takes the last pose.
    if (action.chase) { setPose('surprised'); return undefined; }
    const plan = action.caught ? CAUGHT : HOP;
    for (const [ms, next, x] of plan) at(ms, () => {
      setPose(next === 'rest' ? (action.rest ? 'sit' : expression) : next);
      if (x) setDestination(action.x);
    });
    at(plan[plan.length - 1][0] + (action.rest ? 2780 : 480), () => setAction(null));
    return () => timers.forEach(clearTimeout);
  }, [active, action, expression]);

  if (!allowed) return null;
  function play(event) {
    const {left, width} = track.current.getBoundingClientRect();
    const pointer = event.detail && width;
    const x = pointer ? (event.clientX < left + width / 2 ? 0 : 1) : destination < .5 ? 1 : 0;
    setAction({ x: Math.abs(x - destination) < .25 ? 1 - x : x, rest: true, chase: canRun });
    setBubble(true);
  }

  function finish(shown) {
    setPerforming(false);
    setAction(now => now && { ...now, chase: false, caught: shown });
  }

  function dismiss() {
    setBubble(false);
    orbit.current?.querySelector('.gx-play').focus({ preventScroll: true });
  }

  return <div className="gx-orbit" data-moving={active} ref={orbit}
    onKeyDown={event => { if (event.key === 'Escape' && bubble) { event.stopPropagation(); dismiss(); } }}>
    <div className="gx-home">
      <button type="button" className="gx-play" ref={changeRef} onClick={play} aria-expanded={bubble}
        aria-label={tr('Play with {name}', { name: tr(sign.name) }) + ' · ' + tr(captions[pose])}>
        <span className="gx-track" ref={track} aria-hidden="true">
          <span className="gx-travel" style={{ transform: 'translateX(' + (destination*100) + '%)' }}>
            <span className="gx-perch" data-pose={pose} data-chase={!!action?.chase} data-performing={performing && !!action?.chase}>
              <GalaxyPortrait sign={sign} pose={pose} soft />
              {pose === 'happy' && action && !action.chase && <Particles />}
            </span>
          </span>
        </span>
      </button>
      {active && action?.chase && <GalaxyPerformance sign={sign} scene={1} still={() => track.current.querySelector('.gx-portrait')}
        onStart={() => { setPerforming(true); setPose('happy'); }} onEnd={finish} />}
      <MascotBubble open={bubble} message={message} onChange={() => { dismiss(); onChange(); }} />
    </div>
  </div>;
}

export { GalaxyPortrait };

export function Particles() {
  return <span className="gx-sparks" aria-hidden="true"><i/><i/><i/><i/><i/><i/></span>;
}

const faces = ['run', 'calm', 'happy', 'sit', 'jump', 'surprised', 'concerned', 'angry'];

export function GalaxyCollection({ equipped, onApply, onCancel, onOpenPlans, paused = false }) {
  const { can } = usePlan();
  const [sign, setSign] = useState(equipped || stars[0]);
  const [pose, setPose] = useState('run');
  const motion = useMotionAllowed();
  const allowed = can('premiumMascots');
  const current = sign === equipped;
  return <div className="gx-picker">
    <figure className={'gx-stage habitat-' + sign.effect} data-moving={motion && !paused}>
      <Constellation sign={sign} />
      <Weather effect={sign.effect} paused={paused} />
      {pose === 'run' ? <GalaxyChase key={sign.id} sign={sign} moving={motion && !paused} />
        : <span className="gx-preview" data-pose={pose}><GalaxyPortrait key={sign.id} sign={sign} pose={pose} soft /></span>}
      <figcaption aria-live="polite">
        <Glyph sign={sign}/><strong>{tr(sign.name)}</strong>
        <span>{PLAN_LABELS.pro_plus}</span>
      </figcaption>
    </figure>
    <div className="gx-poses" role="group" aria-label={tr('Expressions')}>
      {faces.map(value => <button type="button" key={value} data-face={value} aria-pressed={value === pose}
        onClick={() => setPose(value)}>{tr(captions[value])}</button>)}
    </div>
    <div className="gx-grid" role="group" aria-label={tr('Galaxy Zodiac')}>
      {stars.map(item => <button type="button" key={item.id} data-galaxy-sign={item.id}
        aria-pressed={item === sign} onClick={() => { setSign(item); setPose('run'); }}>
        <GalaxyPortrait sign={item} pose="calm" small />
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
