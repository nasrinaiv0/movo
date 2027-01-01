import React, { createContext, useContext, useEffect, useId, useRef, useState } from 'react';
import { glideAllowed } from '../lib/dockGlide';

// The reference component samples a static picture. MOVO uses the live
// compositor backdrop, keeping the app and its controls out of the texture.
export const CLARITY = { refraction: 120, dispersion: 63, highlight: 100, blur: 0 };

// The gliding tab highlight is the same lens at the reference's 100% refraction (owner, 2026-12-15). `highlight` is
// recorded for parity with the reference; the light itself is the CSS sheen on the surface, never a rim line.
export const PILL_CLARITY = { ...CLARITY, refraction: 100 };

// A moving drop of glass also magnifies a little across its whole face, like a real convex lens, not only at its
// rounded edge (owner, 2026-12-15: "better refraction"). 0.08 reads as about 1.09×: icons swell slightly under it.
export const DROP_ZOOM = 0.08;

// Largest displacement map rasterized for one surface (device pixels). Larger surfaces use a coarser map: the
// displacement is smooth, so this only bounds the one-off canvas work, never the sharpness of the page behind.
export const LENS_PIXEL_BUDGET = 600000;
// Only a smooth field of offsets and a frost mask. Even a full-height sheet needs no page-sized bitmap.
const MATERIAL_PIXEL_BUDGET = 96000;

/**
 * Lens optics for a rounded rectangle `w`×`h` with corner `radius` (a capsule when the radius is half the height,
 * which is the default and reproduces the original capsule exactly). Only the band along the rounded edge bends.
 */
export function lensGeometry(w, h, density, refraction = CLARITY.refraction, radius = h / 2, zoom = 0, budget = LENS_PIXEL_BUDGET) {
  const r = Math.max(0, Math.min(Number.isFinite(radius) ? radius : h / 2, w / 2, h / 2));
  const scale = Math.min(Math.max(1, Math.min(4, density || 1)), Math.sqrt(budget / Math.max(1, w * h)));
  return { width: Math.max(1, Math.round(w * scale)), height: Math.max(1, Math.round(h * scale)), w, h, r,
    reach: r * 214 / 389, bend: r * 155.5 / 389 * refraction / 100, zoom: Math.max(0, Math.min(0.25, Number(zoom) || 0)) };
}

// Signed distance to the shape's inner (straight-edged) core. The rounded perimeter bends the page; with `zoom` the
// whole face also samples toward its centre (a gentle magnification).
export function lensOffset({ w, h, r, reach, bend, zoom = 0, label = false }, x, y) {
  const height = h ?? 2 * r;
  const dx = Math.max(r, Math.min(x, w - r)) - x, dy = Math.max(r, Math.min(y, height - r)) - y;
  const distance = Math.sqrt(dx * dx + dy * dy);
  const depth = r - distance;
  if (depth < 0) return [0, 0];
  // A sliding chip crosses live type. Taper its displacement smoothly to zero through the text line.
  const strength = label ? Math.min(1, ((height / 2 - y) / (height * .44)) ** 4) : 1;
  const mx = (w / 2 - x) * zoom * strength, my = (height / 2 - y) * zoom * strength;
  if (depth >= reach || !distance) return [mx, my];
  // A quadratic shoulder distributes the same peak bend across the visible edge of the glass.
  // Both displacement and slope reach zero smoothly at the flat centre.
  const t = 1 - depth / reach;
  const amount = bend * t * t * strength / distance;
  return [dx * amount + mx, dy * amount + my];
}

/** Write the horizontal and vertical offsets into the red and green channels and return the SVG scale. */
export function writeLensPixels(lens, bytes) {
  // A rounded rectangle has two mirror axes. Sample just the top-left quarter, even on high-density screens.
  const { width, height } = lens;
  const pixelX = lens.w / width, pixelY = lens.h / height;
  const cols = Math.ceil(width / 2), rows = Math.ceil(height / 2);
  const shifts = new Float32Array(cols * rows * 2);
  let span = 0;
  for (let j = 0, i = 0; j < rows; j++) {
    const y = (j + .5) * pixelY;
    for (let k = 0; k < cols; k++, i += 2) {
      const [xShift, yShift] = lensOffset(lens, (k + .5) * pixelX, y);
      shifts[i] = xShift; shifts[i + 1] = yShift;
      span = Math.max(span, Math.abs(xShift), Math.abs(yShift));
    }
  }
  // The map is scaled to its largest shift so the 8-bit channels keep their full precision (no banding, no clipping).
  span = span || 1;
  const gain = 127.5 / span;
  for (let y = 0, i = 0; y < rows; y++) {
    const top = y * width, bottom = (height - 1 - y) * width;
    for (let x = 0; x < cols; x++, i += 2) {
      const mirror = width - 1 - x;
      const tl = 4 * (top + x), tr = 4 * (top + mirror);
      const bl = 4 * (bottom + x), br = 4 * (bottom + mirror);
      const dx = shifts[i] * gain, dy = shifts[i + 1] * gain;
      bytes[tl] = bytes[bl] = 127.5 + dx;
      bytes[tr] = bytes[br] = 127.5 - dx;
      bytes[tl + 1] = bytes[tr + 1] = 127.5 + dy;
      bytes[bl + 1] = bytes[br + 1] = 127.5 - dy;
      if (lens.frosted) {
        // The two displacement channels stay untouched. In blue store the blend of sharp refraction
        // into frost. The offset already follows the rounded corner, so the fade does too.
        const bend = Math.sqrt(shifts[i] ** 2 + shifts[i + 1] ** 2);
        const face = Math.max(0, 1 - 1.6 * bend / (lens.bend || 1));
        bytes[tl + 2] = bytes[tr + 2] = bytes[bl + 2] = bytes[br + 2] = 255 * face * face * (3 - 2 * face);
      }
      bytes[tl + 3] = bytes[tr + 3] = bytes[bl + 3] = bytes[br + 3] = 255;
    }
  }
  return 2 * span;
}

// Header and chip sizes repeat across screens. Retain only recent geometry PNGs, never page pixels.
const maps = new Map();
const MAX_MAPS = 8;

function displacement(lens) {
  const key = [lens.w, lens.h, lens.r, lens.width, lens.height, lens.bend, lens.zoom, lens.label, lens.frosted].join(':');
  if (maps.has(key)) return maps.get(key);
  const canvas = document.createElement('canvas');
  canvas.width = lens.width;
  canvas.height = lens.height;
  const context = canvas.getContext('2d');
  if (!context) return null;
  const pixels = context.createImageData(lens.width, lens.height);
  const scale = writeLensPixels(lens, pixels.data);
  context.putImageData(pixels, 0, 0);
  const map = { url: canvas.toDataURL(), width: lens.w, height: lens.h, scale };
  if (maps.size >= MAX_MAPS) maps.delete(maps.keys().next().value);
  maps.set(key, map);
  return map;
}

/**
 * Dispersion: each colour channel is displaced by a slightly different amount, so edges split into colour. `split`
 * is the spread between the channels.
 */
export function lensChannels(split) {
  return [
    ['red', 1 + split, '1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0'],
    ['green', 1, '0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0'],
    ['blue', 1 - split, '0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0'],
  ];
}
const CLARITY_SPLIT = CLARITY.dispersion / 100 * .032;
const channels = lensChannels(CLARITY_SPLIT);

/** Chromium (web and the Android WebView) can filter a backdrop through SVG; Safari reports `-webkit-backdrop-filter`. */
export function lensSupported(id = 'movo-lens') {
  return typeof window !== 'undefined' && Boolean(window.CSS?.supports?.('backdrop-filter', `url(#${id})`)) && !window.CSS.supports('-webkit-backdrop-filter', 'none');
}

function cornerRadius(el, w, h) {
  const value = getComputedStyle(el).borderTopLeftRadius || '';
  const n = parseFloat(value);
  if (!Number.isFinite(n)) return h / 2;
  return value.trim().endsWith('%') ? n / 100 * Math.min(w, h) : n;
}

/**
 * Builds the displacement map for one element's live backdrop: from the element's own size (watched), or from a
 * fixed `size` the caller already knows (a highlight whose width is still animating).
 */
function useLensMap(getTarget, id, refraction, enabled = true, size = null, zoom = 0, frosted = false) {
  const [map, setMap] = useState(null);
  const sizeKey = size ? `${size.width}x${size.height}` : '';
  useEffect(() => {
    const target = enabled ? getTarget() : null;
    if (!target || !lensSupported(id)) { setMap(null); return undefined; }
    // Keep listening while motion is disabled, so switching it back on restores the tab and chip lenses.
    const reduce = window.matchMedia?.(
      '(prefers-reduced-transparency: reduce), (forced-colors: active), (prefers-contrast: more)' +
      (zoom ? ', (prefers-reduced-motion: reduce)' : '')
    );
    let last, frame = 0;
    const update = () => {
      frame = 0;
      if (reduce?.matches || (zoom && !glideAllowed())) { last = null; setMap(null); return; }
      const width = size ? size.width : target.offsetWidth, height = size ? size.height : target.offsetHeight;
      if (!width || !height) return;
      // The fixed-size glide core is always a capsule. Do not force a fresh style pass for its radius.
      const radius = size && zoom ? height / 2 : cornerRadius(target, width, height);
      const lens = lensGeometry(width, height, window.devicePixelRatio, refraction, radius, zoom,
        frosted ? MATERIAL_PIXEL_BUDGET : LENS_PIXEL_BUDGET);
      if (last?.w === width && last?.h === height && last?.width === lens.width && last?.height === lens.height && last?.r === lens.r) return;
      last = lens;
      // Only the lens geometry is rasterized, once per size change.
      try { setMap(displacement({ ...lens, frosted, label: Boolean(size && zoom) })); } catch { setMap(null); }
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(update); };
    update();
    const watch = !size && typeof ResizeObserver === 'function' ? new ResizeObserver(schedule) : null;
    watch?.observe(target);
    if (!size) window.addEventListener('resize', schedule);
    reduce?.addEventListener?.('change', update);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      watch?.disconnect();
      window.removeEventListener('resize', schedule);
      reduce?.removeEventListener?.('change', update);
    };
    // The target is read when the effect runs, and sizeKey stands for `size`.
  }, [id, refraction, enabled, sizeKey, zoom, frosted]);
  return map;
}

/**
 * The lens filter. Outside the map the backdrop is passed through unbent (a flat mid-grey map), so a highlight that
 * is still growing toward its new size never shows a gap at its edge. `clear`: the bottom bar's drop bends the bar
 * without splitting it into colour, so no blue or warm fringe (owner, 2026-12-15: "remove that bluish effect").
 */
export function LensFilter({ svgRef, id, map, clear = false, frost = 0 }) {
  return <svg ref={svgRef} width="0" height="0" aria-hidden="true" focusable="false" style={{ position: 'absolute', pointerEvents: 'none' }}>
    {map && (frost > 0 ? <defs>
      <filter id={id} filterUnits="userSpaceOnUse" x="0" y="0" width={map.width} height={map.height} colorInterpolationFilters="sRGB">
        <feImage href={map.url} result="shape" preserveAspectRatio="none" x="0" y="0" width={map.width} height={map.height} />
        <feDisplacementMap in="SourceGraphic" in2="shape" scale={map.scale} xChannelSelector="R" yChannelSelector="G" result="bent" />
        <feColorMatrix in="shape" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 1 0 0" result="face" />
        <feGaussianBlur in="SourceGraphic" stdDeviation={frost} edgeMode="duplicate" result="soft" />
        <feComposite in="soft" in2="face" operator="in" result="interior" />
        <feComposite in="interior" in2="bent" operator="over" />
      </filter>
    </defs> : <defs>
      <filter id={id} filterUnits="userSpaceOnUse" x="0" y="0" width={map.width * 3} height={map.height * 2} colorInterpolationFilters="sRGB">
        <feFlood floodColor="rgb(128,128,128)" result="flat" />
        <feImage href={map.url} result="shape" preserveAspectRatio="none" x="0" y="0" width={map.width} height={map.height} />
        <feComposite in="shape" in2="flat" operator="over" result="rim" />
        {/* Without dispersion the backdrop is bent once, whole. Splitting it into channels and screening them back
            together is exact only on an opaque backdrop: the bar's translucent layer came out grey (owner,
            2026-12-15: the grey drop). */}
        {clear ? <feDisplacementMap in="SourceGraphic" in2="rim" scale={map.scale} xChannelSelector="R" yChannelSelector="G" /> : <>
          {channels.map(([name, scale, values]) => <React.Fragment key={name}>
            <feDisplacementMap in="SourceGraphic" in2="rim" scale={map.scale * scale} xChannelSelector="R" yChannelSelector="G" />
            <feColorMatrix type="matrix" values={values} result={name} />
          </React.Fragment>)}
          <feBlend in="red" in2="green" mode="screen" result="rg" />
          <feBlend in="rg" in2="blue" mode="screen" />
        </>}
      </filter>
    </defs>)}
  </svg>;
}

const barOf = svg => svg?.parentElement || null;
const pillOf = svg => svg?.parentElement?.querySelector('.nav-pill') || null;

/** The whole bar, with the Glass setting on (Clarity, 120% refraction). */
export default function DockRefraction({ frost = 0 }) {
  const ref = useRef(null);
  const map = useLensMap(() => barOf(ref.current), 'movo-lens', CLARITY.refraction, true, null, 0, frost > 0);
  // A backdrop filter on the nav itself would isolate its children from the scrolling page.
  // Put the glass behind them so the selected button can refract the live view too.
  return <>
    <LensFilter svgRef={ref} id="movo-lens" map={map} frost={frost} />
    {map && <span className="dock-lens" aria-hidden="true" />}
  </>;
}

/**
 * The selected tab and the lens that glides between tabs (Clarity at 100% refraction), web and Android. Mounted with or
 * without the Glass setting (the owner asked for this glide everywhere on the web dock); no map is built when the
 * glide itself is off (reduced motion, the iPhone app).
 */
export function PillRefraction() {
  const ref = useRef(null);
  const map = useLensMap(() => pillOf(ref.current), 'movo-pill-lens', PILL_CLARITY.refraction, true, null, DROP_ZOOM);
  return <LensFilter svgRef={ref} id="movo-pill-lens" map={map} clear />;
}

/**
 * True where MOVO's own glass is drawn on the web (web and Android with Liquid Glass on, never the iPhone app).
 * Provided once by App.js; every other lens in the app reads it.
 */
export const LensContext = createContext(false);

/**
 * The same lens on any floating surface (owner, 2026-12-15: "apply these effects across movo with no rim").
 * Returns the filter element to render next to the surface. Once the map exists the surface gets `data-lens` and
 * `--lens-filter: url(#…)`; CSS decides when the backdrop is actually bent (always, or only while gliding).
 * `size` builds the map from a size the caller already knows instead of watching the element; `zoom` magnifies the
 * whole face slightly (moving drops of glass only).
 */
export function useLiquidLens(ref, { enabled = true, refraction = PILL_CLARITY.refraction, size = null, zoom = 0, frost = 0 } = {}) {
  const on = useContext(LensContext) && enabled;
  const id = 'movo-lens-' + useId().replace(/[^a-zA-Z0-9]/g, '');
  const map = useLensMap(() => ref.current, id, refraction, on, size, zoom, frost > 0);
  useEffect(() => {
    const el = ref.current;
    if (!el || !map) return undefined;
    el.style.setProperty('--lens-filter', `url(#${id})`);
    el.setAttribute('data-lens', '');
    return () => { el.style.removeProperty('--lens-filter'); el.removeAttribute('data-lens'); };
  }, [ref, id, map]);
  // Moving chips pass over translucent surfaces, just like the dock's clear drop.
  return on ? <LensFilter id={id} map={map} clear={zoom > 0} frost={frost} /> : null;
}
