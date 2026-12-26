const ICON_PX = 72; // 24pt at 3x
// Bottom bar tabs are larger (owner, 2026-12-22): 28pt, with the Plus scaled to match. Back, header and rail icons stay 24pt.
export const TAB_ICON_PX = 84; // 28pt at 3x
export const TAB_PLUS_MARK = 32; // points, inside the 40pt artwork
// WKWebView can leave a data-URL image without load or error. The bars must never wait on artwork:
// after this deadline the native side draws its fallback (chevron for Back, label-only actions) and a later sync retries.
export const ICON_TIMEOUT_MS = 1200;

// Keep 40pt transparent artwork for Quick Add (27pt glyph); the wide NasrinAI rail retains its original orb.
export const ORB_PX = 120; // 40pt at 3x
const ORB_VIEW = 40;
const ORB_MARK = 27;
const ORB_PAINT = ['fill', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin'];

/** SVG markup for a native bar icon. Monochrome icons are template images; custom-painted artwork may omit the circle fill. */
export function iconMarkup(svg, { original = false, orb, size = ICON_PX } = {}) {
  const clone = svg.cloneNode(true);
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  if (orb) {
    const glyph = orb.mark || ORB_MARK;
    const inset = (ORB_VIEW - glyph) / 2;
    const viewBox = clone.getAttribute('viewBox') || '0 0 24 24';
    const inner = Array.from(clone.childNodes).map(node => new XMLSerializer().serializeToString(node)).join('').replace(/currentColor/g, orb.ink);
    // Keep the icon's own paint (a stroked Plus or a filled mark), in the orb's ink colour.
    const paint = ORB_PAINT.map(name => [name, clone.getAttribute(name)]).filter(([, value]) => value)
      .map(([name, value]) => ` ${name}="${value === 'currentColor' ? orb.ink : value}"`).join('');
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${ORB_PX}" height="${ORB_PX}" viewBox="0 0 ${ORB_VIEW} ${ORB_VIEW}">`
      + (orb.fill ? `<circle cx="${ORB_VIEW / 2}" cy="${ORB_VIEW / 2}" r="${ORB_VIEW / 2}" fill="${orb.fill}"/>` : '')
      + `<svg x="${inset}" y="${inset}" width="${glyph}" height="${glyph}" viewBox="${viewBox}" color="${orb.ink}"${paint || ` fill="${orb.ink}"`}>${inner}</svg></svg>`;
  }
  clone.setAttribute('width', String(size)); clone.setAttribute('height', String(size));
  if (!original) clone.setAttribute('color', '#000000');
  return new XMLSerializer().serializeToString(clone).replace(/currentColor/g, original ? 'currentColor' : '#000000');
}

const iconCache = new Map();
/** Render a web icon (an <svg>) to a PNG for the native bars. Monochrome icons become template images. */
export function iconPng(svg, original = false, orb, size = ICON_PX) {
  if (!svg) return Promise.resolve(undefined);
  const px = orb ? ORB_PX : size;
  const markup = iconMarkup(svg, { original, orb, size });
  if (iconCache.has(markup)) return iconCache.get(markup);
  const job = new Promise((resolve) => {
    const img = new Image();
    let settled = false;
    const finish = (png) => {
      if (settled) return;
      settled = true; clearTimeout(deadline);
      resolve(png);
    };
    const deadline = setTimeout(() => finish(undefined), ICON_TIMEOUT_MS);
    img.onload = () => {
      if (settled) return;
      try {
        const canvas = document.createElement('canvas'); canvas.width = px; canvas.height = px;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, px, px);
        // A successful decode can still produce a transparent template in
        // WKWebView. Check the alpha channel once, before caching the artwork.
        const { data } = ctx.getImageData(0, 0, px, px);
        if (!data.some((value, i) => i % 4 === 3 && value > 32)) return finish(undefined);
        const prefix = 'data:image/png;base64,';
        const encoded = canvas.toDataURL('image/png');
        finish(encoded.startsWith(prefix) ? encoded.slice(prefix.length) || undefined : undefined);
      } catch { finish(undefined); }
    };
    img.onerror = () => finish(undefined);
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`;
  });
  iconCache.set(markup, job);
  // Share an in-flight decode, but let the next sync retry any kind of failure.
  job.then(png => { if (!png && iconCache.get(markup) === job) iconCache.delete(markup); });
  return job;
}
