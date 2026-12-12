import React, { useEffect, useRef } from 'react';
import { canAnimate } from '../lib/motion';
import { MovoMark } from './MovoLogo';

// The still is the first paint and stays available throughout the WebGL lifecycle.
export default function JadeCards() {
  const host = useRef(null);
  useEffect(() => {
    const node = host.current;
    if (!canAnimate() || !window.WebGL2RenderingContext || navigator.connection?.saveData) return undefined;
    const media = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)');
    let visible = !window.IntersectionObserver;
    let disposed = false;
    let loading = false;
    let scene;
    const stop = () => {
      disposed = true;
      node.classList.remove('jade-ready');
      scene?.dispose();
      scene = null;
    };
    const update = () => {
      if (disposed) return;
      if (!canAnimate() || navigator.connection?.saveData) { stop(); return; }
      const active = visible && !document.hidden;
      if (scene) { scene.setActive(active); return; }
      if (!active || loading) return;
      loading = true;
      import('../lib/jadeScene').then(({ mountJadeScene }) => {
        loading = false;
        if (disposed || !visible || document.hidden || !canAnimate()) return;
        scene = mountJadeScene(node, stop);
        scene.setActive(true);
      }).catch(stop);
    };
    const observer = window.IntersectionObserver && new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      update();
    });
    observer?.observe(node);
    const preference = new MutationObserver(update);
    preference.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    media?.addEventListener?.('change', update);
    navigator.connection?.addEventListener?.('change', update);
    document.addEventListener('visibilitychange', update);
    update();
    return () => {
      observer?.disconnect();
      preference.disconnect();
      media?.removeEventListener?.('change', update);
      navigator.connection?.removeEventListener?.('change', update);
      document.removeEventListener('visibilitychange', update);
      stop();
    };
  }, []);
  return <span className="jade-cards" ref={host} aria-hidden="true">
    <span className="intro-card">
      <MovoMark size={27} tone="white" />
      <svg className="intro-engraving" viewBox="0 0 160 102" fill="none" stroke="currentColor" strokeWidth=".8">
        {Array.from({ length: 14 }, (_, i) => <path key={i} transform={`translate(${i * 5} 0)`} d="M32 106C91 77 44 33 100 -4" />)}
      </svg>
      <i />
    </span>
  </span>;
}
