import { useContext, useEffect, useRef } from 'react';
import { LensContext } from '../components/DockRefraction';
import { glassEngineSupported, loadGlassEngine } from './engine';
import { mountGlass } from './layer';
import './Glass.css';

/** Mounted once inside the app shell. Draws nothing itself. */
export default function GlassLayer({ appearance, clarity = 0.5 }) {
  const on = useContext(LensContext);
  const mark = useRef(null);
  useEffect(() => {
    const root = mark.current?.closest('.movo-app');
    if (!on || !root || !glassEngineSupported()) return undefined;
    let layer = null, gone = false;
    loadGlassEngine().then(kit => {
      if (gone) return;
      layer = mountGlass(kit, root, { appearance, tintAmount: 1 - clarity });
      root.setAttribute('data-glass-engine', ''); // an attribute: React rewrites the shell's classes
    }).catch(() => { /* the present look stays */ });
    return () => { gone = true; root.removeAttribute('data-glass-engine'); layer?.destroy(); };
  }, [on, appearance, clarity]);
  return <span ref={mark} hidden data-lg-ignore="" />;
}
