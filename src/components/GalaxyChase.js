import React, { useEffect, useRef, useState } from 'react';
import { GalaxyPortrait } from './GalaxyPortrait';
import GalaxyPerformance from './GalaxyPerformance';
import './GalaxyChase.css';

/** A folded plane at rest. Its wings take the colours of the character's own scenery, its outline is the drawings' ink. */
function PaperPlane() {
  return <svg className="gx-plane" viewBox="-2 -2 72 60" aria-hidden="true" focusable="false">
    <path className="gx-fold" d="M5 14 66 3 39 52 28 30 20 39 17 23Z" />
    <path className="gx-paper" d="M2 12 66 3 19 24Z" />
    <path className="gx-keel" d="M19 24 66 3 23 31 20 39Z" />
    <path className="gx-paper" d="M23 30 66 3 39 49Z" />
    <path className="gx-ink" d="M2 12 66 3 39 52 28 32 20 39 18 24Z" />
  </svg>;
}

/** Nothing runs while the stage is scrolled away. */
function useOnScreen(host) {
  const [seen, setSeen] = useState(true);
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined' || !host.current) return undefined;
    const observer = new IntersectionObserver(entries => setSeen(entries[entries.length - 1].isIntersecting));
    observer.observe(host.current);
    return () => observer.disconnect();
  }, [host]);
  return seen;
}

/**
 * The chase of the owner's Vayad fox, for every Galaxy character: it watches a paper plane, runs after it, turns with it at
 * both sides and stands still again before the next lap. The plane never crosses the face. Without motion, and on a device
 * that cannot run the engine, the watching character and a resting plane are shown.
 */
export default function GalaxyChase({ sign, moving }) {
  const host = useRef(null);
  const seen = useOnScreen(host);
  const [state, setState] = useState('waiting');
  return <span className="gx-chase" data-state={state} ref={host} aria-hidden="true">
    <span className="gx-watching"><GalaxyPortrait sign={sign} pose="surprised" bare /><PaperPlane /></span>
    {(moving || state === 'running') && state !== 'failed' && <GalaxyPerformance sign={sign} moving={moving && seen}
      still={() => host.current.querySelector('.gx-portrait')}
      onStart={() => setState('running')} onEnd={() => setState('failed')} />}
  </span>;
}
