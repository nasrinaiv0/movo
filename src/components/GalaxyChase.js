import React, { useEffect, useRef, useState } from 'react';
import { GalaxyPortrait, useRunSheet } from './GalaxyPortrait';
import './GalaxyChase.css';

/** A folded plane. Its wings take the colours of the character's own scenery, its outline is the drawings' ink. */
export function PaperPlane() {
  return <span className="gx-flight" aria-hidden="true">
    <svg className="gx-plane" viewBox="-2 -2 72 60" focusable="false">
      <path className="gx-fold" d="M5 14 66 3 39 52 28 30 20 39 17 23Z" />
      <path className="gx-paper" d="M2 12 66 3 19 24Z" />
      <path className="gx-keel" d="M19 24 66 3 23 31 20 39Z" />
      <path className="gx-paper" d="M23 30 66 3 39 49Z" />
      <path className="gx-ink" d="M2 12 66 3 39 52 28 32 20 39 18 24Z" />
    </svg>
  </span>;
}

/** Two dots the plane leaves behind, on its own path a moment later. */
export const Traces = () => <><span className="gx-flight gx-trace" /><span className="gx-flight gx-trace" /></>;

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
 * The chase of the owner's Vayad fox, for every Galaxy character: it watches a paper plane, runs after it with eight
 * separate footfalls, turns with it at both sides and stands still again before the next lap. The plane never crosses
 * the face. Without motion only the watching character and a resting plane are shown.
 */
export default function GalaxyChase({ sign, moving }) {
  const host = useRef(null);
  const seen = useOnScreen(host);
  const ready = useRunSheet(sign, moving, 0);
  return <span className="gx-chase" data-ready={ready && seen} ref={host} aria-hidden="true">
    <span className="gx-watching"><GalaxyPortrait sign={sign} pose="surprised" bare /></span>
    {ready && <>
      <span className="gx-runner"><GalaxyPortrait sign={sign} pose="run" bare /></span>
      <Traces />
    </>}
    <PaperPlane />
  </span>;
}
