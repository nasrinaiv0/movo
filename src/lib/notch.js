/*
 * Outline of a box with a smooth notch cut out of its top-right corner (for a pill to sit in).
 *   w, h: box size · nw, nh: notch size · R: box corner radius · f: fillet where the notch meets the edges
 *   rn: radius of the notch's inner corner (pill radius + gap, so the cut follows the pill).
 * Returns an SVG path in box pixels. Radii are clamped so the outline stays valid at any size.
 */
export function notchPath(w, h, nw, nh, { R = 22, f = 14, rn = 26, rtl = false } = {}) {
  const r = Math.max(0, Math.min(R, h / 2, (w - nw) / 2));
  const fi = Math.max(0, Math.min(f, nh / 2, (w - nw) / 3));
  const n = Math.max(0, Math.min(rn, nh - fi, nw - fi));
  const x = w - nw;
  const p = (v) => Math.round(v * 100) / 100;
  // Reflect both the horizontal coordinates and arc sweep for a leading cut.
  const horizontal = v => p(rtl ? w - v : v);
  const arc = (radius, end, y, inside = false) =>
    `A${p(radius)} ${p(radius)} 0 0 ${inside === rtl ? 1 : 0} ${horizontal(end)} ${p(y)}`;
  return [
    `M${horizontal(r)} 0`, `H${horizontal(x - fi)}`, arc(fi, x, fi),
    `V${p(nh - n)}`, arc(n, x + n, nh, true),
    `H${horizontal(w - fi)}`, arc(fi, w, nh + fi),
    `V${p(h - r)}`, arc(r, w - r, h),
    `H${horizontal(r)}`, arc(r, 0, h - r),
    `V${p(r)}`, arc(r, r, 0), 'Z',
  ].join(' ');
}

/** CSS mask value (an inline SVG) that shows the box everywhere except the notch. */
export function notchMask(w, h, nw, nh, opts) {
  const mirror = opts?.rtl ? ' transform="translate(' + w + ' 0) scale(-1 1)"' : '';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><path${mirror} d="${notchPath(w, h, nw, nh, { ...opts, rtl: false })}"/></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}
