import { useContext, useEffect, useRef } from 'react';
import { LensContext, lensSupported } from '../components/DockRefraction';
import AndroidGlass from './AndroidGlass';
import { glassEngineSupported, loadGlassEngine } from './engine';
import { mountGlass } from './layer';
import './Glass.css';

/** Mounted once inside the app shell. UIKit handles the iPhone and iPad app separately. */
export default function GlassLayer({ appearance, clarity = 0.5, android = false }) {
  const on = useContext(LensContext);
  const direct = android && lensSupported();
  const mark = useRef(null);
  const active = useRef(null);
  const options = useRef(null);
  // The kit can update the live materials. Keep the last committed values even while its chunk loads.
  useEffect(() => {
    options.current = { appearance, tintAmount: 1 - clarity };
    active.current?.scene.configure(options.current);
  }, [appearance, clarity]);
  useEffect(() => {
    const root = mark.current?.closest('.movo-app');
    if (!on || direct || !root || !glassEngineSupported()) return undefined;
    let gone = false;
    const stop = () => {
      gone = true;
      root.removeAttribute('data-glass-engine');
      active.current?.destroy();
      active.current = null;
    };
    loadGlassEngine().then(kit => {
      if (gone) return;
      active.current = mountGlass(kit, root, { ...options.current, onFailure: stop });
      if (active.current.scene.error) { stop(); return; }
      root.setAttribute('data-glass-engine', ''); // an attribute: React rewrites the shell's classes
    }).catch(() => { /* the present look stays */ });
    return stop;
  }, [on, direct]);
  if (on && direct) return <AndroidGlass clarity={clarity} />;
  return <span ref={mark} hidden data-lg-ignore="" />;
}
