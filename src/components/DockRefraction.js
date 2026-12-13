import React, { useEffect, useRef, useState } from 'react';

// The reference component samples a static picture. MOVO uses the live
// compositor backdrop, keeping the app and its controls out of the texture.
export const CLARITY = { refraction: 120, dispersion: 63, highlight: 100, blur: 0 };

export function lensGeometry(w, h, density) {
  const scale = Math.max(1, Math.min(4, density || 1));
  return { width: Math.round(w * scale), height: Math.round(h * scale), w, h, r: h / 2,
    reach: h * 107 / 389, bend: h * 77.75 / 389 * CLARITY.refraction / 100 };
}

// Signed distance to the capsule's center line. Only the rounded perimeter
// displaces the page, leaving a wide, optically flat center.
export function lensOffset({ w, r, reach, bend }, x, y) {
  const dx = Math.max(r, Math.min(x, w - r)) - x, dy = r - y;
  const distance = Math.hypot(dx, dy);
  const depth = r - distance;
  if (depth >= reach || depth < 0 || !distance) return [0, 0];
  const amount = bend * Math.pow(1 - depth / reach, 4.44) / distance;
  return [dx * amount, dy * amount];
}

function displacement(lens) {
  const canvas = document.createElement('canvas');
  canvas.width = lens.width;
  canvas.height = lens.height;
  const context = canvas.getContext('2d');
  if (!context) return null;
  const pixels = context.createImageData(lens.width, lens.height);
  const bytes = pixels.data;
  const pixelX = lens.w / lens.width, pixelY = lens.h / lens.height;
  for (let j = 0, i = 0; j < lens.height; j++) {
    const y = (j + .5) * pixelY;
    for (let k = 0; k < lens.width; k++, i += 4) {
      const [xShift, yShift] = lensOffset(lens, (k + .5) * pixelX, y);
      bytes[i] = 127.5 + 127.5 * xShift / lens.bend;
      bytes[i + 1] = 127.5 + 127.5 * yShift / lens.bend;
      bytes[i + 3] = 255;
    }
  }
  context.putImageData(pixels, 0, 0);
  return { url: canvas.toDataURL(), width: lens.w, height: lens.h, scale: 2 * lens.bend };
}

const lensId = 'movo-lens';
const split = CLARITY.dispersion / 100 * .032;
const channels = [
  ['red', 1 + split, '1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0'],
  ['green', 1, '0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0'],
  ['blue', 1 - split, '0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0'],
];

export default function DockRefraction() {
  const ref = useRef(null);
  const [map, setMap] = useState(null);
  useEffect(() => {
    const nav = ref.current?.parentElement;
    if (!nav || !window.CSS?.supports?.('backdrop-filter', `url(#${lensId})`) ||
        window.CSS.supports('-webkit-backdrop-filter', 'none')) return;
    const reduce = window.matchMedia('(prefers-reduced-transparency: reduce), (forced-colors: active), (prefers-contrast: more)');
    let last;
    const update = () => {
      if (reduce.matches) { last = null; setMap(null); return; }
      const width = nav.offsetWidth, height = nav.offsetHeight;
      if (!height || width < height) return;
      const lens = lensGeometry(width, height, window.devicePixelRatio);
      if (last?.width === lens.width && last?.height === lens.height) return;
      last = lens;
      // Only the lens geometry is rasterized, once per size change.
      try { setMap(displacement(lens)); } catch { setMap(null); }
    };
    update();
    const watch = typeof ResizeObserver === 'function' ? new ResizeObserver(update) : null;
    watch?.observe(nav);
    window.addEventListener('resize', update);
    reduce.addEventListener?.('change', update);
    return () => {
      watch?.disconnect();
      window.removeEventListener('resize', update);
      reduce.removeEventListener?.('change', update);
    };
  }, []);
  return <svg ref={ref} width="0" height="0" aria-hidden="true" focusable="false" style={{ position: 'absolute', pointerEvents: 'none' }}>
    {map && <defs>
      <filter id={lensId} filterUnits="userSpaceOnUse" x="0" y="0" width={map.width} height={map.height} colorInterpolationFilters="sRGB">
        <feImage href={map.url} result="rim" preserveAspectRatio="none" x="0" y="0" width={map.width} height={map.height} />
        {channels.map(([name, scale, values]) => <React.Fragment key={name}>
          <feDisplacementMap in="SourceGraphic" in2="rim" scale={map.scale * scale} xChannelSelector="R" yChannelSelector="G" />
          <feColorMatrix type="matrix" values={values} result={name} />
        </React.Fragment>)}
        <feBlend in="red" in2="green" mode="screen" result="rg" />
        <feBlend in="rg" in2="blue" mode="screen" />
      </filter>
    </defs>}
  </svg>;
}
