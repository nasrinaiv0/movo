import { useEffect, useMemo, useRef, useState } from 'react';
import { useLiquidLens } from '../components/DockRefraction';
import { loadGlassEngine } from './engine';
import { attachPress, watchParts } from './layer';
import { ANDROID_PARTS } from './parts';
import './AndroidGlass.css';

// A WebView can refract its compositor backdrop directly. Keep the kit's press physics but never
// send the whole screen to a second renderer on every tab change, scroll or keypress.
function pressClock() {
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  let frame = 0, last = 0, step = null;
  const tick = now => {
    frame = 0;
    const dt = Math.min(.05, Math.max(0, now - last) / 1000);
    last = now;
    if (step?.(now, dt)) requestFrame();
  };
  const requestFrame = () => {
    if (step && !frame) { last = performance.now(); frame = requestAnimationFrame(tick); }
  };
  return {
    get reducedMotion() { return Boolean(reduce?.matches); },
    requestFrame,
    animate(fn) {
      step = fn;
      requestFrame();
      return () => { step = null; if (frame) cancelAnimationFrame(frame); frame = 0; };
    },
  };
}

export function barFrost(clarity) {
  return Math.round(14 - 10 * clarity);
}

function Material({ element, part, clarity }) {
  const target = useMemo(() => ({ current: element }), [element]);
  const frost = part.options.material === 'clear' ? 2 : barFrost(clarity) + (part.options.floating ? 6 : 0);
  return useLiquidLens(target, { frost });
}

export default function AndroidGlass({ clarity }) {
  const mark = useRef(null);
  const [surfaces, setSurfaces] = useState([]);
  useEffect(() => {
    const root = mark.current?.closest('.movo-app');
    if (!root) return undefined;
    root.setAttribute('data-android-glass', '');
    let gone = false, detachPress, nextId = 0;
    const held = new Map();
    const unwatch = watchParts(root, ANDROID_PARTS, wanted => {
      let changed = false;
      for (const [element, entry] of held) if (wanted.get(element) !== entry.part) {
        element.removeAttribute('data-glass');
        held.delete(element);
        changed = true;
      }
      for (const [element, part] of wanted) if (!held.has(element)) {
        element.setAttribute('data-glass', part.name);
        held.set(element, { element, part, id: ++nextId });
        changed = true;
      }
      if (changed) setSurfaces([...held.values()]);
    });
    loadGlassEngine().then(kit => {
      if (!gone) detachPress = attachPress(kit, root, pressClock());
    }).catch(() => { /* CSS still handles the press. */ });
    return () => {
      gone = true;
      unwatch();
      detachPress?.();
      root.removeAttribute('data-android-glass');
      for (const element of held.keys()) element.removeAttribute('data-glass');
    };
  }, []);
  return <span ref={mark} data-glass-defs="" aria-hidden="true" style={{ position: 'absolute', width: 0, height: 0, pointerEvents: 'none' }}>
    {surfaces.map(({ id, element, part }) => <Material key={id} element={element} part={part} clarity={clarity} />)}
  </span>;
}
