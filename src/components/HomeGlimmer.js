import React, { useEffect, useRef, useState } from 'react';
import { SEASONS } from '../lib/seasonalThemes';
import { useDocumentVisible } from '../lib/useDocumentVisible';
import './HomeGlimmer.css';

// Only the Home preview and live header share this light. Launch artwork stays independent.
export default function HomeGlimmer({ season }) {
  const host = useRef(null);
  const visible = useDocumentVisible();
  const [inView, setInView] = useState(true);
  const palette = SEASONS[season?.id]?.colors;
  useEffect(() => {
    if (!host.current || typeof IntersectionObserver === 'undefined') return undefined;
    const observer = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting));
    observer.observe(host.current);
    return () => observer.disconnect();
  }, [palette]);
  if (!palette) return null;
  return <span ref={host} className="season-decor home-glimmer" aria-hidden="true"
    data-season={season.id} data-lit={visible && inView} style={{ '--glint': palette[0] }}>
    {[0, 1, 2, 3, 4].map(i => <svg key={i} viewBox="0 0 20 20" focusable="false">
      <path d="M10 0C11 8 12 9 20 10Q11 11 10 20Q9 11 0 10Q9 9 10 0Z" fill="currentColor" />
    </svg>)}
  </span>;
}
