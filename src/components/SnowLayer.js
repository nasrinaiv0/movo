import React, { useMemo } from 'react';
import { canAnimate } from '../lib/motion';
import { useDocumentVisible } from '../lib/useDocumentVisible';
import './SnowLayer.css';

// Three depths: distant flakes are small, faint and slow; near flakes are larger, brighter and faster (2.5D parallax).
const DEPTHS = [
  { name: 'far', count: 18, size: [1.6, 2.6], fall: [20, 28], opacity: [0.4, 0.6], drift: 10, sway: [3, 6] },
  { name: 'mid', count: 12, size: [2.8, 4], fall: [14, 19], opacity: [0.6, 0.8], drift: 18, sway: [5, 9] },
  { name: 'near', count: 7, size: [4.5, 6.5], fall: [9, 13], opacity: [0.75, 0.95], drift: 26, sway: [8, 13] },
];

// Seeded so the same flakes appear on every render (no reshuffle when the app re-renders).
function seeded(seed) {
  let s = seed >>> 0;
  return () => { s = (Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9) >>> 0; return s / 4294967296; };
}
const between = (rand, [lo, hi]) => lo + rand() * (hi - lo);
const fixed = (n, digits = 2) => Number(n.toFixed(digits));

/** Pure: the flakes of every depth, with their CSS custom properties. */
export function snowFlakes(seed = 2512) {
  const rand = seeded(seed);
  return DEPTHS.flatMap(depth => Array.from({ length: depth.count }, () => {
    const fall = between(rand, depth.fall);
    return {
      depth: depth.name,
      style: {
        '--x': `${fixed(rand() * 100)}%`,
        '--size': `${fixed(between(rand, depth.size), 1)}px`,
        '--o': fixed(between(rand, depth.opacity)),
        '--fall': `${fixed(fall, 1)}s`,
        // A negative delay starts each flake part-way down, so the screen is never empty at first.
        '--delay': `${fixed(-rand() * fall, 1)}s`,
        '--drift': `${fixed((rand() - 0.5) * 2 * depth.drift, 1)}px`,
        '--sway': `${fixed(between(rand, depth.sway), 1)}px`,
        '--sway-time': `${fixed(2.6 + rand() * 2.4, 1)}s`,
      },
    };
  }));
}

/*
 * Owner-controlled falling snow (owner console → App Experience; `seasonal_theme.snow`) behind the content of every
 * page. Decorative only: hidden from screen readers, never takes taps, paused while the page is hidden and not drawn
 * at all with reduced motion.
 */
export default function SnowLayer() {
  const visible = useDocumentVisible();
  const flakes = useMemo(() => snowFlakes(), []);
  if (!canAnimate()) return null;
  return <div className={`movo-snow${visible ? '' : ' is-paused'}`} aria-hidden="true">
    {flakes.map((flake, i) => <i key={i} className={`flake ${flake.depth}`} style={flake.style}><b /></i>)}
  </div>;
}
