/** Settings → Appearance → Depth: 0 is flat, 100 is the strongest shadows and shading. */
export const DEFAULT_DEPTH = 30;

export function depthOf(value) {
  const depth = Number(value);
  return value === null || value === '' || !Number.isFinite(depth) ? DEFAULT_DEPTH : Math.min(100, Math.max(0, Math.round(depth)));
}

/** The multiplier Elevation.css applies to every shadow and highlight. */
export const reliefFor = value => String(depthOf(value) / 100);

export function depthLabel(value) {
  const depth = depthOf(value);
  if (depth <= 10) return 'Flat';
  return depth >= 67 ? 'Deep' : 'Soft';
}
