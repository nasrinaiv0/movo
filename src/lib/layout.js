import { useEffect, useState } from 'react';
import { Capacitor, registerPlugin } from '@capacitor/core';
import { nativePlatform } from './platform';

const MovoWindow = registerPlugin('MovoWindow');

/*
 * Keep the active screen in one safe pane. A second usable segment can host navigation.
 * Continuous displays use the available width, regardless of device name.
 */
export const BREAKPOINTS = { tablet: 768, desktop: 1100 };
/** Narrowest content area that fits a list beside its detail. A tablet's halves are not equal: the rail takes from one. */
export const COLUMNS_MIN = 600;
const TABLET_COLUMNS_MIN = 800;
const DESKTOP_COLUMNS_MIN = 1180;
/** Desktop windows with room for a third column on Home. */
const DESKTOP_WIDE = 1360;
const RAIL_WIDTH = 76;
const TABLET_RAIL_WIDTH = 92;

/**
 * Four designs, one rule each (owner, 2026-12-25). `width` and `short` are the window's width and the display's
 * shorter side, `ratio` the display's longer side over it. The display is used where a keyboard would shrink the window.
 *   fold     unfolded phone: one fold, or a touch display close to square. Bottom bar, two equal halves.
 *   desktop  a browser with a mouse. Sidebar with every destination. Installed apps never are.
 *   tablet   everything else with room for a rail.
 */
export function deviceKind({ width, short, ratio, touch = false, native = '', folds = 0 }) {
  const square = (touch || native === 'android') && native !== 'ios' && short >= 600 && ratio < 1.3;
  if (width >= COLUMNS_MIN && (folds === 1 || square)) return 'fold';
  if (width < BREAKPOINTS.tablet) return 'phone';
  return width >= BREAKPOINTS.desktop && !native && !touch ? 'desktop' : 'tablet';
}

/** Only geometry crosses this bridge. Never persist device posture in account preferences. */
export function panesFromNative(value, width, height) {
  if (!value || !Number.isFinite(value.width) || !Number.isFinite(value.height)
      || value.width <= 0 || value.height <= 0 || !Array.isArray(value.folds)) return [];
  const sx = width / value.width, sy = height / value.height;
  let panes = [{ x: 0, y: 0, width, height }];
  for (const fold of value.folds.slice(0, 2)) {
    if (fold?.separating !== true || !['left', 'top', 'right', 'bottom'].every(key => Number.isFinite(fold[key]))) continue;
    const left = fold.left * sx, right = fold.right * sx, top = fold.top * sy, bottom = fold.bottom * sy;
    if (left < 0 || top < 0 || right < left || bottom < top || right > width || bottom > height) continue;
    panes = panes.flatMap(pane => {
      if (top <= pane.y + 1 && bottom >= pane.y + pane.height - 1 && left > pane.x && right < pane.x + pane.width) {
        return [{ ...pane, width: left - pane.x }, { ...pane, x: right, width: pane.x + pane.width - right }];
      }
      if (left <= pane.x + 1 && right >= pane.x + pane.width - 1 && top > pane.y && bottom < pane.y + pane.height) {
        return [{ ...pane, height: top - pane.y }, { ...pane, y: bottom, height: pane.y + pane.height - bottom }];
      }
      return [pane];
    });
  }
  return panes.length > 1 ? panes : [];
}

export function preferredPane(panes, width, height, rtl = false) {
  if (!Array.isArray(panes) || panes.length < 2 || panes.length > 4) return null;
  const valid = panes.every(p => ['x', 'y', 'width', 'height'].every(key => Number.isFinite(p?.[key]))
    && p.width > 0 && p.height > 0 && p.x >= 0 && p.y >= 0 && p.x + p.width <= width + 1 && p.y + p.height <= height + 1);
  if (!valid) return null;
  if (panes.some((a, i) => panes.slice(i + 1).some(b => Math.min(a.x + a.width, b.x + b.width) > Math.max(a.x, b.x)
      && Math.min(a.y + a.height, b.y + b.height) > Math.max(a.y, b.y)))) return null;
  // Prefer the largest usable pane; equal panes follow reading order. Zero-width creases are valid boundaries.
  return [...panes].sort((a, b) => b.width * b.height - a.width * a.height || a.y - b.y || (rtl ? b.x - a.x : a.x - b.x))[0];
}

function browserPanes() {
  try {
    const segments = window.getWindowSegments?.() || window.viewport?.segments || window.visualViewport?.segments;
    if (segments) return Array.from(segments, p => ({ x: p.left ?? p.x, y: p.top ?? p.y, width: p.width, height: p.height }));
    // Some WebViews expose CSS segments without the JavaScript segments API.
    if (!window.matchMedia('(horizontal-viewport-segments: 2)').matches && !window.matchMedia('(vertical-viewport-segments: 2)').matches) return [];
    const horizontal = window.matchMedia('(horizontal-viewport-segments: 2)').matches;
    return [0, 1].map(index => {
      const probe = document.createElement('i');
      const at = horizontal ? `${index} 0` : `0 ${index}`;
      probe.style.cssText = `position:fixed;visibility:hidden;pointer-events:none;left:env(viewport-segment-left ${at},0px);top:env(viewport-segment-top ${at},0px);width:env(viewport-segment-width ${at},0px);height:env(viewport-segment-height ${at},0px)`;
      document.documentElement.appendChild(probe);
      const box = probe.getBoundingClientRect(); probe.remove();
      return { x: box.x, y: box.y, width: box.width, height: box.height };
    });
  } catch { return []; }
}

/** A display folded like a book divides at its middle, so a list and its detail can keep their halves. */
const foldsAtMiddle = (posture, pane, other, width) => posture === 'book'
  && Math.abs((Math.min(pane.x + pane.width, other.x + other.width) + Math.max(pane.x, other.x)) / 2 - width / 2) <= 12;

const read = (nativeGeometry = null, ignoreFold = false, unfoldedPhone = false) => {
  if (typeof window === 'undefined' || !window.matchMedia) return { mode: 'phone', dual: false };
  const mq = (q) => { try { return window.matchMedia(q).matches; } catch { return false; } };
  const width = document.documentElement.clientWidth || window.innerWidth;
  const height = window.innerHeight;
  const ios = document.documentElement.dataset.iosWindow;
  let geometry = nativeGeometry;
  if (ios) {
    try { geometry = JSON.parse(ios); } catch { /* Unusable host data falls back to browser segments. */ }
  }
  const nativePanes = ignoreFold ? [] : panesFromNative(geometry, width, height);
  const panes = nativePanes.length || ignoreFold ? nativePanes : browserPanes();
  const pane = preferredPane(panes, width, height, document.documentElement.dir === 'rtl');
  // Only a validated, aligned pair can share the UI. Trifolds and slivers keep one safe workspace.
  const other = pane && panes.length === 2 ? panes.find(p => p !== pane) : null;
  const posture = other && panes.every(p => p.width >= 280 && p.height >= 240) && (
    (other.y === pane.y && other.height === pane.height && pane.height >= 360 && 'book')
    || (other.x === pane.x && other.width === pane.width && pane.width >= 420 && 'tabletop')
  );
  const dual = !ignoreFold && (!!pane || mq('(horizontal-viewport-segments: 2)') || mq('(vertical-viewport-segments: 2)'));
  const wideDual = !ignoreFold && mq('(horizontal-viewport-segments: 2)');
  const root = document.documentElement;
  // An iPhone Duo host says where the system puts its bars. Absent everywhere else.
  const bars = !dual && ['left', 'right', 'bottom'].includes(root.dataset.iosBars) ? root.dataset.iosBars : null;
  const display = [window.screen?.width || width, window.screen?.height || height];
  const short = Math.min(...display);
  const kind = bars || dual ? null : unfoldedPhone ? 'fold' : deviceKind({ width, short, ratio: Math.max(...display) / short,
    touch: mq('(pointer: coarse)'), native: nativePlatform() === 'web' ? '' : nativePlatform(), folds: geometry?.folds?.length });
  const fold = kind === 'fold';
  const sized = bars === 'bottom' || fold ? 'phone' : pane ? (pane.width >= BREAKPOINTS.desktop ? 'desktop' : pane.width >= BREAKPOINTS.tablet ? 'tablet' : 'phone')
    : mq(`(min-width: ${BREAKPOINTS.desktop}px)`) ? 'desktop' : (mq(`(min-width: ${BREAKPOINTS.tablet}px)`) || wideDual) ? 'tablet' : 'phone';
  const mode = sized === 'desktop' && kind === 'tablet' ? 'tablet' : sized;
  // A new UIKit host can place the rail on the right. Width includes the
  // 64 pt control strip and two 6 pt gutters, even during the initial handoff.
  const flags = root.classList;
  const rightRail = bars ? bars !== 'bottom'
    : !dual && flags.contains('ios-right-rail') && (width >= 600 || flags.contains('ios-vertical-bars'));
  const barInset = bars ? parseFloat(root.style.getPropertyValue('--ios-bar-inset')) || RAIL_WIDTH : RAIL_WIDTH;
  const usable = pane?.width ?? (rightRail ? width - barInset : width);
  const room = width - TABLET_RAIL_WIDTH;
  // A phone on its side is as wide as a small tablet, but too low for two panes.
  const columns = bars || fold ? usable >= COLUMNS_MIN
    : !dual && short >= 600 && (mode === 'desktop' ? width >= DESKTOP_COLUMNS_MIN : mode === 'tablet' && !rightRail && room >= COLUMNS_MIN);
  // An upright tablet pairs menus with their pages, but a list of records keeps its width and its details slide in.
  const panel = mode === 'tablet' && !dual && !rightRail && short >= 600 && room < TABLET_COLUMNS_MIN;
  const wide = mode === 'desktop' && width >= DESKTOP_WIDE;
  const expanded = mode === 'phone' && (bars || fold || usable < BREAKPOINTS.tablet) && usable >= (rightRail ? 560 : 600);
  const visibleHeight = Math.min(window.visualViewport?.height || height, height);
  const splitChat = rightRail && usable >= 560 && visibleHeight <= 500;
  const keyboardCompact = rightRail && visibleHeight < (splitChat ? 300 : 425);
  const size = usable < 360 ? { cover: true } : expanded ? { expanded: true } : {};
  // The same screen without its fold, for views that already leave the middle of the display clear.
  const unfolded = foldsAtMiddle(posture, pane, other, width) ? read(nativeGeometry, true, !root.dataset.iosBars) : null;
  const book = unfolded?.columns ? { book: { ...unfolded, folded: true } } : {};
  return { mode, dual, ...book, ...size, ...(rightRail ? { rightRail: true } : {}), ...(bars ? { bars } : {}), ...(columns ? { columns: true } : {}), ...(fold ? { fold: true } : {}), ...(wide ? { wide: true } : {}), ...(panel ? { panel: true } : {}), ...(splitChat ? { splitChat: true } : {}), ...(keyboardCompact ? { keyboardCompact: true } : {}), ...(pane ? { pane } : {}), ...(posture ? { posture, companion: other } : {}) };
};

/** Larger text needs a wider half: below this many pixels per unit of text size the panes become one column again. */
const HALF_MIN = 290;
/** The measured layout for a person's text size. Two halves that would break words become the phone's single column. */
export function layoutForText(layout, scale, width = window.innerWidth) {
  const halved = layout.expanded || layout.fold || layout.book;
  if (!halved || width / 2 >= HALF_MIN * scale) return layout;
  const { expanded, columns, book, ...single } = layout;
  // Held sideways the height is what runs out, so the conversation and its composer stay side by side.
  return layout.splitChat ? { ...single, expanded } : single;
}

export function useLayout() {
  const [layout, setLayout] = useState(read);
  useEffect(() => {
    let frame = 0, stopped = false, nativeGeometry = null, generation = 0, listener;
    const update = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(() => {
      if (!stopped) setLayout(cur => { const next = read(nativeGeometry); return JSON.stringify(next) === JSON.stringify(cur) ? cur : next; });
    }); };
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    window.visualViewport?.addEventListener('resize', update);
    const direction = new MutationObserver(update);
    direction.observe(document.documentElement, { attributes: true, attributeFilter: ['dir', 'class', 'data-ios-window', 'data-ios-bars'] });
    const queries = ['(horizontal-viewport-segments: 2)', '(vertical-viewport-segments: 2)', '(pointer: coarse)', `(min-width: ${BREAKPOINTS.tablet}px)`, `(min-width: ${BREAKPOINTS.desktop}px)`].map(q => window.matchMedia?.(q));
    queries.forEach(q => q?.addEventListener?.('change', update));
    if (Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android') {
      const receive = value => { if (!stopped) { nativeGeometry = value; generation++; update(); } };
      listener = MovoWindow.addListener('windowLayoutChanged', receive);
      Promise.resolve(listener).catch(() => {}); // Older installed binaries retain the responsive browser fallback.
      MovoWindow.getWindowLayout().then(value => { if (!stopped && generation === 0) receive(value); }).catch(() => {});
    }
    update();
    return () => {
      stopped = true; cancelAnimationFrame(frame);
      direction.disconnect();
      window.removeEventListener('resize', update); window.removeEventListener('orientationchange', update);
      window.visualViewport?.removeEventListener('resize', update);
      queries.forEach(q => q?.removeEventListener?.('change', update));
      Promise.resolve(listener).then(handle => handle?.remove()).catch(() => {});
    };
  }, []);
  return layout;
}
