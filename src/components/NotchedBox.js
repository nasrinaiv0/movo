import React, { useLayoutEffect, useRef, useState } from 'react';
import { notchMask, notchPath } from '../lib/notch';

const GAP = 6;

/**
 * A box with a smooth cut in its top inline-end corner holding `corner` (e.g. the month pill).
 * A geometric path avoids decoding an SVG image to paint the whole balance in WKWebView.
 * Only engines without CSS path support need the older image mask.
 */
export default function NotchedBox({ className = '', label, corner, children, rtl = false }) {
  const box = useRef(null); const slot = useRef(null);
  const [cut, setCut] = useState(''); const [notchWidth, setNotchWidth] = useState(0);
  useLayoutEffect(() => {
    const el = box.current; const pill = slot.current;
    if (!el || !pill) return undefined;
    const update = () => {
      const w = el.offsetWidth; const h = el.offsetHeight; const pw = pill.offsetWidth; const ph = pill.offsetHeight;
      if (!w || !h || !pw || !ph) return;
      const R = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 22;
      const options = { R, rtl, f: 14, rn: ph / 2 + GAP };
      const path = `path("${notchPath(w, h, pw + GAP, ph + GAP, options)}")`;
      setCut(window.CSS?.supports?.('clip-path', path) ? path
        : notchMask(w, h, pw + GAP, ph + GAP, options));
      setNotchWidth(pw + GAP);
    };
    update();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(update); ro.observe(el); ro.observe(pill);
    return () => ro.disconnect();
  }, [rtl]);
  // --notch-w lets the box's own content (a label on the first row) stop short of the cut.
  const shape = cut.startsWith('path(') ? { clipPath: cut } : cut ? { WebkitMaskImage: cut, maskImage: cut } : undefined;
  return <div className={`notched-box${cut ? ' is-cut' : ''}`} style={notchWidth ? { '--notch-w': `${notchWidth}px` } : undefined}>
    <section ref={box} className={className} aria-label={label} style={shape}>{children}</section>
    <div ref={slot} className="notch-slot">{corner}</div>
  </div>;
}
