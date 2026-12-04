import React, { useMemo } from 'react';
import { seasonShapes } from '../lib/seasonalThemes';

/*
 * Holiday decorations (lib/seasonalThemes.js): original vector shapes drawn behind the Home header's content. They
 * are decorative only (hidden from screen readers, never clickable) and fade in once; there is no looping motion.
 */
export default function SeasonalDecor({ season, className = '', aspect = 'xMaxYMin slice', viewBox = '0 0 400 100' }) {
  // Decoration must never take Home down: any drawing error just leaves the header plain.
  const shapes = useMemo(() => { try { return seasonShapes(season?.id); } catch { return []; } }, [season?.id]);
  if (!shapes.length) return null;
  return <svg className={`season-decor ${className}`.trim()} data-season={season.id} viewBox={viewBox} preserveAspectRatio={aspect} aria-hidden="true" focusable="false">
    {shapes.map(([Tag, attrs], i) => <Tag key={i} {...attrs} />)}
  </svg>;
}
