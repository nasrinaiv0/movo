import React, { useEffect, useRef, useState } from 'react';
import { useChristmasBonnet, useZodiacCostume } from '../components/ChristmasBonnet';
import { companionSettings } from './policy';
import { stills, waves } from './poses';
import useActivity from './useActivity';
import './companion.css';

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
  const mode = useActivity(host, paused, suspended);
  const [loaded, setLoaded] = useState(false);
  current.current.action = action;
  current.current.restart = play;
  useEffect(() => {
    if (mode !== 'live' || failed) return undefined;
    let stopped = false, dispose;
    const node = host.current;
    current.current.rtl = node.closest('[dir]')?.dir === 'rtl';
    const failure = () => { if (!stopped) setFailed(true); };
    const load = () => import(/* webpackChunkName: "movo-companion" */ './rig/stage').then(({ mountStage }) => {
      if (stopped || !node.isConnected || document.hidden) return;
      dispose = mountStage(node, sign, { accent, costume }, current, failure);
      if (!stopped) setLoaded(true);
    }).catch(failure);
    const task = window.requestIdleCallback ? window.requestIdleCallback(load, { timeout: 350 }) : setTimeout(load, 18);
    return () => {
      stopped = true;
      if (window.cancelIdleCallback) window.cancelIdleCallback(task); else clearTimeout(task);
      dispose?.();
      setLoaded(false);
    };
  }, [mode, failed, accent, costume, sign]);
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
  return <span className="companion-stage" data-action={action} data-sign={sign} data-render={live ? '3d' : failed ? 'fallback' : mode}
    style={{ width: size }} onPointerMove={look} onPointerDown={look} onPointerUp={reset} onPointerLeave={reset} onPointerCancel={reset}
    aria-hidden="true">
    <span className="companion-view" ref={host} />
    {!live && <span className="companion-fallback">{fallback}</span>}
  </span>;
}
