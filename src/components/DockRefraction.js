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
// The bottom bar's drop swells out of the bar like the iPhone tab bar and magnifies more: about 1.14×.
export const DOCK_DROP_ZOOM = 0.12;

// Largest displacement map rasterized for one surface (device pixels). Larger surfaces use a coarser map: the
// displacement is smooth, so this only bounds the one-off canvas work, never the sharpness of the page behind.
export const LENS_PIXEL_BUDGET = 600000;

/**
 * Lens optics for a rounded rectangle `w`×`h` with corner `radius` (a capsule when the radius is half the height,
 * which is the default and reproduces the original capsule exactly). Only the band along the rounded edge bends.
 */
export function lensGeometry(w, h, density, refraction = CLARITY.refraction, radius = h / 2, zoom = 0) {
  const r = Math.max(0, Math.min(Number.isFinite(radius) ? radius : h / 2, w / 2, h / 2));
  const scale = Math.min(Math.max(1, Math.min(4, density || 1)), Math.sqrt(LENS_PIXEL_BUDGET / Math.max(1, w * h)));
  return { width: Math.max(1, Math.round(w * scale)), height: Math.max(1, Math.round(h * scale)), w, h, r,
    reach: r * 214 / 389, bend: r * 155.5 / 389 * refraction / 100, zoom: Math.max(0, Math.min(0.25, Number(zoom) || 0)) };
}

// Signed distance to the shape's inner (straight-edged) core. The rounded perimeter bends the page; with `zoom` the
// whole face also samples toward its centre (a gentle magnification), still fading to nothing at the very edge.
export function lensOffset({ w, h, r, reach, bend, zoom = 0 }, x, y) {
  const height = h ?? 2 * r;
  const dx = Math.max(r, Math.min(x, w - r)) - x, dy = Math.max(r, Math.min(y, height - r)) - y;
  const distance = Math.hypot(dx, dy);
  const depth = r - distance;
  if (depth < 0) return [0, 0];
  const mx = zoom ? (w / 2 - x) * zoom : 0, my = zoom ? (height / 2 - y) * zoom : 0;
  if (depth >= reach || !distance) return [mx, my];
  const amount = bend * Math.pow(1 - depth / reach, 4.44) / distance;
  return [dx * amount + mx, dy * amount + my];
}

function displacement(lens) {
  const canvas = document.createElement('canvas');
  canvas.width = lens.width;
  canvas.height = lens.height;
  const context = canvas.getContext('2d');
  if (!context) return null;
  const pixelX = lens.w / lens.width, pixelY = lens.h / lens.height;
  const shifts = new Float32Array(lens.width * lens.height * 2);
  let span = 0;
  for (let j = 0, i = 0; j < lens.height; j++) {
    const y = (j + .5) * pixelY;
    for (let k = 0; k < lens.width; k++, i += 2) {
      const [xShift, yShift] = lensOffset(lens, (k + .5) * pixelX, y);
      shifts[i] = xShift; shifts[i + 1] = yShift;
      span = Math.max(span, Math.abs(xShift), Math.abs(yShift));
    }
  }
  // The map is scaled to its largest shift so the 8-bit channels keep their full precision (no banding, no clipping).
  span = span || 1;
  const pixels = context.createImageData(lens.width, lens.height);
  const bytes = pixels.data;
  for (let i = 0, b = 0; i < shifts.length; i += 2, b += 4) {
    bytes[b] = 127.5 + 127.5 * shifts[i] / span;
    bytes[b + 1] = 127.5 + 127.5 * shifts[i + 1] / span;
    bytes[b + 3] = 255;
  }
  context.putImageData(pixels, 0, 0);
  return { url: canvas.toDataURL(), width: lens.w, height: lens.h, scale: 2 * span };
}

/**
 * Dispersion: each colour channel is displaced by a slightly different amount, so edges split into colour. `split`
 * is the spread between the channels; `warm` moves green with red, so the fringe reads yellow on one side and blue on
 * the other, like the iPhone tab bar's glass, instead of red and cyan.
 */
export function lensChannels(split, warm = 0) {
  return [
    ['red', 1 + split, '1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0'],
    ['green', 1 + split * warm, '0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0'],
    ['blue', 1 - split, '0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0'],
  ];
}
const CLARITY_SPLIT = CLARITY.dispersion / 100 * .032;
const channels = lensChannels(CLARITY_SPLIT);
// The moving drop (bottom bar and chip rows) splits colour visibly: yellow and blue fringes along what it bends
// (owner, 2026-12-15: "where is the refraction that the colour sometimes looks yellow").
export const DROP_SPLIT = 0.12;
// Mostly neutral: a little green follows red so the warm fringe is a faint gold, not a strong yellow (owner, 2026-12-15).
const dropChannels = lensChannels(DROP_SPLIT, 0.25);

/** Chromium (web and the Android WebView) can filter a backdrop through SVG; Safari reports `-webkit-backdrop-filter`. */
function lensSupported(id) {
  return Boolean(window.CSS?.supports?.('backdrop-filter', `url(#${id})`)) && !window.CSS.supports('-webkit-backdrop-filter', 'none');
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
function useLensMap(getTarget, id, refraction, enabled = true, size = null, zoom = 0) {
  const [map, setMap] = useState(null);
  const sizeKey = size ? `${size.width}x${size.height}` : '';
  useEffect(() => {
    const target = enabled ? getTarget() : null;
    if (!target || !lensSupported(id)) { setMap(null); return undefined; }
    const reduce = window.matchMedia('(prefers-reduced-transparency: reduce), (forced-colors: active), (prefers-contrast: more)');
    let last, frame = 0;
    const update = () => {
      frame = 0;
      if (reduce.matches) { last = null; setMap(null); return; }
      const width = size ? size.width : target.offsetWidth, height = size ? size.height : target.offsetHeight;
      if (!width || !height) return;
      const lens = lensGeometry(width, height, window.devicePixelRatio, refraction, cornerRadius(target, width, height), zoom);
      if (last?.width === lens.width && last?.height === lens.height && last?.r === lens.r) return;
      last = lens;
      // Only the lens geometry is rasterized, once per size change.
      try { setMap(displacement(lens)); } catch { setMap(null); }
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(update); };
    update();
    const watch = !size && typeof ResizeObserver === 'function' ? new ResizeObserver(schedule) : null;
    watch?.observe(target);
    if (!size) window.addEventListener('resize', schedule);
    reduce.addEventListener?.('change', update);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      watch?.disconnect();
      window.removeEventListener('resize', schedule);
      reduce.removeEventListener?.('change', update);
    };
    // The target is read when the effect runs, and sizeKey stands for `size`.
  }, [id, refraction, enabled, sizeKey, zoom]);
  return map;
}

/**
 * The lens filter. Outside the map the backdrop is passed through unbent (a flat mid-grey map), so a highlight that
 * is still growing toward its new size never shows a gap at its edge.
 */
export function LensFilter({ svgRef, id, map, drop = false }) {
  return <svg ref={svgRef} width="0" height="0" aria-hidden="true" focusable="false" style={{ position: 'absolute', pointerEvents: 'none' }}>
    {map && <defs>
      <filter id={id} filterUnits="userSpaceOnUse" x="0" y="0" width={map.width * 3} height={map.height * 2} colorInterpolationFilters="sRGB">
        <feFlood floodColor="rgb(128,128,128)" result="flat" />
        <feImage href={map.url} result="shape" preserveAspectRatio="none" x="0" y="0" width={map.width} height={map.height} />
        <feComposite in="shape" in2="flat" operator="over" result="rim" />
        {(drop ? dropChannels : channels).map(([name, scale, values]) => <React.Fragment key={name}>
          <feDisplacementMap in="SourceGraphic" in2="rim" scale={map.scale * scale} xChannelSelector="R" yChannelSelector="G" />
          <feColorMatrix type="matrix" values={values} result={name} />
        </React.Fragment>)}
        <feBlend in="red" in2="green" mode="screen" result="rg" />
        <feBlend in="rg" in2="blue" mode="screen" />
      </filter>
    </defs>}
  </svg>;
}

const barOf = svg => svg?.parentElement || null;
const pillOf = svg => svg?.parentElement?.querySelector('.nav-pill') || null;

/** The whole bar, with the Glass setting on (Clarity, 120% refraction). */
export default function DockRefraction() {
  const ref = useRef(null);
  const map = useLensMap(() => barOf(ref.current), 'movo-lens', CLARITY.refraction);
  return <LensFilter svgRef={ref} id="movo-lens" map={map} />;
}

/**
 * The tab highlight while it glides between tabs (Clarity at 100% refraction), web and Android. Mounted with or
 * without the Glass setting (the owner asked for this glide everywhere on the web dock); no map is built when the
 * glide itself is off (reduced motion, the iPhone app).
 */
export function PillRefraction() {
  const ref = useRef(null);
  const map = useLensMap(() => pillOf(ref.current), 'movo-pill-lens', PILL_CLARITY.refraction, glideAllowed(), null, DOCK_DROP_ZOOM);
  return <LensFilter svgRef={ref} id="movo-pill-lens" map={map} drop />;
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
export function useLiquidLens(ref, { enabled = true, refraction = PILL_CLARITY.refraction, size = null, zoom = 0 } = {}) {
  const on = useContext(LensContext) && enabled;
  const id = 'movo-lens-' + useId().replace(/[^a-zA-Z0-9]/g, '');
  const map = useLensMap(() => ref.current, id, refraction, on, size, zoom);
  useEffect(() => {
    const el = ref.current;
    if (!el || !map) return undefined;
    el.style.setProperty('--lens-filter', `url(#${id})`);
    el.setAttribute('data-lens', '');
    return () => { el.style.removeProperty('--lens-filter'); el.removeAttribute('data-lens'); };
  }, [ref, id, map]);
  return on ? <LensFilter id={id} map={map} drop={zoom > 0} /> : null;
}
