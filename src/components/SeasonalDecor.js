import React, { useId, useMemo } from 'react';
import { seasonScene } from '../lib/seasonalThemes';
import { canAnimate } from '../lib/motion';
import { useDocumentVisible } from '../lib/useDocumentVisible';
import './SeasonalDecor.css';

// Round objects at least this large (viewBox units) get shading, so they read as solid baubles, coins and lanterns.
const SHADE_MIN_RADIUS = 5;

const radiusOf = ({ tag, attrs }) => (tag === 'circle' ? Number(attrs.r) : tag === 'ellipse' ? Math.min(Number(attrs.rx), Number(attrs.ry)) : 0);

/** The shape plus, for large round shapes, a shade and a gloss overlay with the same geometry (2.5D volume). */
function Solid({ item, shade, gloss }) {
  const { tag: Tag, attrs } = item;
  const shaded = radiusOf(item) >= SHADE_MIN_RADIUS;
  const { fill, opacity, stroke, strokeWidth, ...geometry } = attrs;
  return <>
    <Tag {...attrs} />
    {shaded && <Tag {...geometry} fill={`url(#${shade})`} />}
    {shaded && <Tag {...geometry} fill={`url(#${gloss})`} />}
  </>;
}

/** Consecutive shapes that hang from the same point swing together as one group. */
function groupSwings(items) {
  const groups = [];
  for (const item of items) {
    const last = groups[groups.length - 1];
    const key = item.swing ? item.swing.join(',') : '';
    if (key && last?.key === key) last.items.push(item);
    else groups.push({ key, swing: item.swing, items: [item] });
  }
  return groups;
}

/*
 * Holiday decorations (lib/seasonalThemes.js): original vector art drawn behind the Home header's content, as a calm
 * 2.5D scene. Distant sparkles drift slowly, floating pieces drift the other way, hanging ornaments swing gently and
 * large round shapes are shaded. Decorative only (hidden from screen readers, never clickable). Motion pauses while
 * the page is hidden and is off with reduced motion; `flat` draws the same picture without depth or motion.
 */
export default function SeasonalDecor({ season, className = '', aspect = 'xMaxYMin slice', viewBox = '0 0 400 100', flat = false }) {
  const uid = useId().replace(/:/g, '');
  const visible = useDocumentVisible();
  // Decoration must never take Home down: any drawing error just leaves the header plain.
  const scene = useMemo(() => { try { return seasonScene(season?.id); } catch { return []; } }, [season?.id]);
  if (!scene.length) return null;
  const shade = `sd-shade-${uid}`, gloss = `sd-gloss-${uid}`;
  const live = !flat && canAnimate();
  const layer = name => scene.filter(item => item.layer === name);
  const classes = ['season-decor', live && 'sd-live', live && !visible && 'sd-paused', className].filter(Boolean).join(' ');
  return <svg className={classes} data-season={season.id} viewBox={viewBox} preserveAspectRatio={aspect} aria-hidden="true" focusable="false">
    <defs>
      <radialGradient id={shade} cx="50%" cy="38%" r="62%">
        <stop offset="55%" stopColor="#000" stopOpacity="0" />
        <stop offset="100%" stopColor="#000" stopOpacity=".32" />
      </radialGradient>
      <radialGradient id={gloss} cx="34%" cy="30%" r="38%">
        <stop offset="0%" stopColor="#fff" stopOpacity=".7" />
        <stop offset="100%" stopColor="#fff" stopOpacity="0" />
      </radialGradient>
    </defs>
    <g className="sd-far">{layer('far').map((item, i) => <item.tag key={i} {...item.attrs} className={i % 3 === 0 ? 'sd-twinkle' : undefined} style={{ '--sd-i': i % 5 }} />)}</g>
    <g className="sd-mid">{layer('mid').map((item, i) => <Solid key={i} item={item} shade={shade} gloss={gloss} />)}</g>
    <g className="sd-near">{groupSwings(layer('near')).map((group, i) => group.swing
      ? <g key={i} className="sd-swing" style={{ transformOrigin: `${group.swing[0]}px ${group.swing[1]}px`, '--sd-i': i % 3 }}>
        {group.items.map((item, j) => <Solid key={j} item={item} shade={shade} gloss={gloss} />)}
      </g>
      : group.items.map((item, j) => <Solid key={`${i}-${j}`} item={item} shade={shade} gloss={gloss} />))}</g>
  </svg>;
}
