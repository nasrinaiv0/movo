import React, { useEffect, useRef } from 'react';
import {
  GlassGroup as SharedGlass, GlassScene, GlassSurface as LiquidGlass, useHasGlassScene,
} from '@moerat/liquid-glass/react';

export { GlassScene };

export const material = Object.freeze({
  tint: 'auto', tintOpacity: 0.7, frost: 10, refraction: 1, depth: 20,
  zoom: 1, dispersion: 0, shine: 1, lightAngle: 0, shadow: 0.5,
  saturation: 1, brightness: 1, elasticity: 1, followPointer: false,
});

function SceneBoundary({ children }) {
  return useHasGlassScene() ? children :
    <GlassScene tintAmount={material.tintOpacity}>{children}</GlassScene>;
}

export function GlassGroup({ merge = 3, ...props }) {
  return <SceneBoundary><SharedGlass spacing={merge} {...props} /></SceneBoundary>;
}

// Use the installed renderer for refraction. Finish with diffuse light inside
// the silhouette so touching the artwork never produces a rim or cast shadow.
export default function GlassSurface({ width = 320, height = 72, borderRadius = 40,
  shape, style, children, ...attributes }) {
  const p = { ...material };
  for (const key of Object.keys(material)) {
    if (attributes[key] !== undefined) p[key] = attributes[key];
    delete attributes[key];
  }
  if (p.dispersion !== 0) throw new RangeError('MOVO glass uses neutral channels only');
  const alpha = Math.max(0, Math.min(1, p.tintOpacity));
  const mask = shape ? 'url(' + JSON.stringify(shape) + ') center / contain no-repeat' : undefined;
  const radius = shape ? 0 : borderRadius;
  const soften = 'blur(' + p.frost + 'px) saturate(' + p.saturation + ') brightness(' + p.brightness + ')';
  const pane = (
    <LiquidGlass
      {...attributes}
      radius={radius} smoothing={0} bleed={0} floating={false}
      material={p.refraction && p.frost ? 'regular' : 'clear'}
      specular={p.followPointer} adaptive={p.tint === 'auto'}
      tint={p.tint === 'auto' ? null : p.tint}
      style={{
        position: 'relative', width, height, borderRadius: radius, overflow: 'hidden',
        transform: p.zoom === 1 ? undefined : 'scale(' + p.zoom + ')',
        backdropFilter: soften, WebkitBackdropFilter: soften,
        background: 'linear-gradient(' + p.lightAngle + 'deg, transparent 30%, rgba(255,255,255,' + p.shine * alpha * .085 + ')), rgba(127,127,127,' + .14 * alpha + ')',
        boxShadow: 'inset 0 0 ' + p.depth + 'px rgba(0,0,0,' + p.shadow * .29 + ')',
        '--lens-time': 190 * p.elasticity + 'ms', ...(!shape && style),
      }}
    >
      {children}
    </LiquidGlass>
  );
  // The renderer inserts its own canvas beside the element. Clip both
  // together so a silhouette never acquires a rectangular backing.
  return <SceneBoundary>
    {shape ? <div style={{
      position: 'relative', isolation: 'isolate', width, height, overflow: 'hidden',
      mask, WebkitMask: mask, ...style,
    }}>{pane}</div> : pane}
  </SceneBoundary>;
}

// The existing buttons own focus and clicks. Arrow keys move the selection
// and the passive lens follows the same controlled value.
export function GlassLens({ value, onChange, count = 3, inset = 4 }) {
  const lens = useRef(null);
  useEffect(() => {
    const nav = lens.current.parentElement.querySelector('nav');
    if (!nav) return;
    function move(event) {
      const buttons = Array.from(nav.querySelectorAll('button'));
      const from = buttons.indexOf(event.target);
      if (from < 0 || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      const delta = (event.key === 'ArrowLeft' ? -1 : 1) * (getComputedStyle(nav).direction === 'rtl' ? -1 : 1);
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 :
        (from + delta + buttons.length) % buttons.length;
      if (!buttons[next].disabled) {
        onChange(next);
        buttons[next].focus();
      }
    }
    nav.addEventListener('keydown', move);
    return () => nav.removeEventListener('keydown', move);
  }, [onChange]);
  return <span ref={lens} aria-hidden="true" data-glass-lens={value}
    style={{ position: 'absolute', pointerEvents: 'none', top: inset, bottom: inset,
      insetInlineStart: 'calc(' + inset + 'px + (100% - ' + 2 * inset + 'px) * ' + value / count + ')',
      width: 'calc((100% - ' + 2 * inset + 'px) / ' + count + ')', borderRadius: 999,
      background: 'rgba(255,255,255,.16)', transition: 'inset-inline-start var(--lens-time) ease-out' }} />;
}
