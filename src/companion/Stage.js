import React, { useEffect, useRef, useState } from 'react';
import { useChristmasBonnet, useZodiacCostume } from '../components/ChristmasBonnet';
import { companionSettings } from './policy';
import { stills, waves } from './poses';
import useActivity from './useActivity';
import './companion.css';

// Set once this device has shown it cannot animate even the lightest version. Later stages start with a still.
let tooSlow = false;

async function readyStage(sign) {
  const stage = await import(/* webpackChunkName: "movo-companion" */ './rig/stage');
  await stage.loadLight(sign);
  return stage;
}

// The caller resolves eligibility before passing a sign. A preview is temporary.
// The graphics code receives only a catalog ID, gesture, color and numeric gaze.
export default function Stage({ sign = 'aries', action = 'welcome', prefs, classic = false, suspended = false,
  paused = false, size = '100%', children, play = 0, force = false }) {
  const { enabled, paused: stopped, accent } = companionSettings(prefs);
  const bonnet = useChristmasBonnet();
  const zodiac = useZodiacCostume();
  const costume = classic ? bonnet : zodiac;
  if (!enabled && !force) return children;
  return <Live key={[sign, accent, costume].join('-')} sign={sign} action={action} accent={accent} costume={costume}
    size={size} play={play} paused={stopped || paused} suspended={suspended}>{children}</Live>;
}

function Live({ sign, action, accent, costume, size, paused, suspended, play, children }) {
  const host = useRef(null);
  const current = useRef({});
  const [failed, setFailed] = useState(() => navigator.deviceMemory <= 2);
  const [slow, setSlow] = useState(() => tooSlow);
  const mode = useActivity(host, paused || slow, suspended);
  const [loaded, setLoaded] = useState(false);
  // The last 3D picture stays in place while a sheet is open or motion is off, instead of another drawing style.
  const [posed, setPosed] = useState(false);
  current.current.action = action;
  current.current.restart = play;
  useEffect(() => {
    if (mode !== 'live' || failed) return undefined;
    let stopped = false, dispose, last = null;
    const node = host.current;
    current.current.rtl = node.closest('[dir]')?.dir === 'rtl';
    const failure = (reason, photo) => {
      if (stopped) return;
      if (reason !== 'slow') { setFailed(true); return; }
      tooSlow = true;
      last = photo;
      setSlow(true);
    };
    const load = () => readyStage(sign).then(({ mountStage }) => {
      if (stopped || !node.isConnected || document.hidden) return;
      dispose = mountStage(node, sign, { accent, costume }, current, failure);
      if (!stopped) setLoaded(true);
    }).catch(failure);
    const task = window.requestIdleCallback ? window.requestIdleCallback(load, { timeout: 350 }) : setTimeout(load, 18);
    return () => {
      stopped = true;
      if (window.cancelIdleCallback) window.cancelIdleCallback(task); else clearTimeout(task);
      const photo = dispose?.() || last;
      if (photo) node.replaceChildren(photo);
      setPosed(!!photo);
      setLoaded(false);
    };
  }, [mode, failed, accent, costume, sign]);
  useEffect(() => {
    if (mode !== 'still' || failed || navigator.connection?.saveData) return undefined;
    let stopped = false;
    const node = host.current;
    const pose = () => readyStage(sign).then(({ photograph }) => {
      if (stopped || !node.isConnected || document.hidden) return;
      const photo = photograph(node.clientWidth, sign, { accent, costume }, action, node.closest('[dir]')?.dir === 'rtl');
      if (photo) { node.replaceChildren(photo); setPosed(true); }
    }).catch(() => { /* The still artwork below is already showing. */ });
    const task = setTimeout(pose, 60);
    return () => { stopped = true; clearTimeout(task); };
  }, [mode, failed, accent, costume, sign, action]);
  const look = e => {
    const r = host.current.getBoundingClientRect();
    if (r.width && r.height) current.current.pointer = { x: (e.clientX - r.left) * 2 / r.width - 1, y: (e.clientY - r.top) * 2 / r.height - 1 };
  };
  const reset = () => { current.current.pointer = null; };
  const [missing, setMissing] = useState(false);
  const wave = action === 'waving' || action === 'welcome';
  const compact = failed && mode === 'live' && wave;
  const fallback = !missing && !costume && Object.hasOwn(stills, sign) && wave
    ? <img src={compact ? waves[sign] : stills[sign]} draggable={false} alt="" onError={() => setMissing(true)} /> : children;
  const live = mode === 'live' && loaded && !failed;
  const picture = posed && !failed;
  // Pictures of the 3D model are framed like the live one. The drawn mascots are not.
  const framing = live || picture || fallback !== children ? 'studio' : 'drawn';
  return <span className="companion-stage" data-action={action} data-sign={sign} data-render={live ? '3d' : failed ? 'fallback' : mode} data-framing={framing}
    style={{ width: size }} onPointerMove={look} onPointerDown={look} onPointerUp={reset} onPointerLeave={reset} onPointerCancel={reset}
    aria-hidden="true">
    <span className="companion-view" ref={host} />
    {!live && !picture && <span className="companion-fallback">{fallback}</span>}
  </span>;
}
