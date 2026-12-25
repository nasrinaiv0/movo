import { useEffect, useRef, useState } from 'react';

/** Motion is skipped in tests and for people who ask their device to reduce it. */
export function canAnimate() {
  if (typeof window === 'undefined' || process.env.NODE_ENV === 'test') return false;
  if (typeof document !== 'undefined' && document.documentElement.classList.contains('ios-reduce-motion')) return false;
  try { return !window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return true; }
}

/*
 * Going back to a page shows it as it was, at once (owner, 2026-11-12): for a moment after a Back, amounts that
 * appear start at their value instead of counting up from zero.
 */
let instantUntil = 0;
const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
export function showInstantly(ms = 500) { instantUntil = now() + ms; }
export function isInstant() { return now() < instantUntil; }

const FRAME_PATIENCE = 60; // ms; a browser that is drawing at all has drawn a frame by then

/**
 * Runs `task` once the tapped control has been painted. The graphics chip can be too busy to paint at all, as while it
 * prepares the glass just after the start; then `task` runs anyway, so a tap never waits for the picture.
 */
export function afterPaint(task) {
  let done = false;
  const run = () => { if (!done) { done = true; clearTimeout(late); task(); } };
  const late = setTimeout(run, FRAME_PATIENCE);
  requestAnimationFrame(() => setTimeout(run, 0));
}

/** Always show an exact amount on entry. Ease only between subsequent changes. */
export function useCountUp(target, duration = 400) {
  const [value, setValue] = useState(target);
  const from = useRef(target);
  useEffect(() => {
    if (from.current === target) return undefined;
    if (!canAnimate() || isInstant()) { setValue(target); from.current = target; return undefined; }
    const start = performance.now(); const origin = from.current; let raf;
    const tick = (now) => {
      const t = Math.min(1, (now - start) / duration); const eased = 1 - (1 - t) ** 4;
      const next = t >= 1 ? target : origin + (target - origin) * eased; from.current = next; setValue(next);
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, duration]);
  return value;
}

/* Where the last tap landed, so an appearance change can fill in from that point. */
let origin = null;
if (typeof document !== 'undefined') {
  document.addEventListener('pointerdown', (e) => { origin = { x: e.clientX, y: e.clientY, t: Date.now() }; }, { capture: true, passive: true });
}
function revealOrigin() {
  if (origin && Date.now() - origin.t < 1500) return origin;
  const el = typeof document !== 'undefined' ? document.activeElement : null;
  const r = el && el !== document.body ? el.getBoundingClientRect() : null;
  return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : { x: window.innerWidth / 2, y: window.innerHeight / 2 };
}

/**
 * Runs `update` so the new appearance fills in as a circle growing from the tap point.
 * Updates queued in the same tick share one reveal. Falls back to an instant change.
 */
let queue = null;
export function revealChange(update, flush) {
  if (queue) { queue.push(update); return; }
  if (!canAnimate() || typeof document.startViewTransition !== 'function') { update(); return; }
  queue = [update];
  const { x, y } = revealOrigin();
  const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
  const root = document.documentElement;
  root.classList.add('appearance-reveal');
  let transition;
  try {
    transition = document.startViewTransition(() => { const pending = queue; queue = null; flush(() => pending.forEach(fn => fn())); });
  } catch {
    const pending = queue; queue = null; root.classList.remove('appearance-reveal'); pending.forEach(fn => fn()); return;
  }
  transition.ready.then(() => root.animate(
    { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
    { duration: 620, easing: 'cubic-bezier(.22,1,.36,1)', pseudoElement: '::view-transition-new(root)' }
  )).catch(() => {});
  transition.finished.finally(() => root.classList.remove('appearance-reveal'));
}
