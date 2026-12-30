import { MovoNative } from './native';
import { nativePlatform } from './platform';
import { canAnimate } from './motion';

/*
 * iOS app: Apple's own Liquid Glass (UIGlassEffect) behind MOVO's web sheets (owner, 2026-12-13).
 *
 * The system material can only blur native layers, and a sheet's page is drawn inside the web view. So, for the
 * topmost sheet:
 *   1. capture: the new sheet stays hidden for a frame or two while iOS snapshots the page at full screen
 *      resolution (it is modal, so the page behind it does not change while it is open);
 *   2. reveal: the sheet slides in exactly as before, with its normal opaque background;
 *   3. glass: once settled, the native side places that snapshot, the dim layer and a UIGlassEffect panel the size
 *      of the sheet under the web view, and the web view shows only the sheet's own content on top
 *      (`html.native-sheet-glass`).
 * Dragging, closing, a sheet opened on top, a change of window width or any native refusal (Reduce Transparency,
 * old iOS, a failed snapshot) returns the sheet to its normal opaque look. The web, Android and tests are unchanged.
 */

export const CAPTURE_TIMEOUT_MS = 180; // a sheet is never held back longer than this
export const SETTLE_FALLBACK_MS = 650; // longest sheet entrance (.55s) plus a frame or two
const ROOT_CLASS = 'native-sheet-glass';
const ACTIVE_ATTR = 'data-glass-active';
// Glass tint: the sheet's own colour at this strength keeps every line of text at its normal contrast.
export const TINT_ALPHA = 0.66;

const defaults = () => ({ platform: nativePlatform(), bridge: MovoNative, doc: typeof document === 'undefined' ? null : document });
let deps = null;
const env = () => deps || defaults();
/** Tests swap the platform, bridge and document. */
export function configureSheetGlass(next) { deps = next ? { ...defaults(), ...next } : null; reset(); }

export function sheetGlassSupported() {
  const { platform, bridge, doc } = env();
  if (platform !== 'ios' || !bridge || !doc || doc.documentElement.classList.contains('ios-reduce-transparency')) return false;
  const app = doc.querySelector('.movo-app');
  return !app || app.classList.contains('glass-on');
}

const stack = []; // open sheets, oldest first
let shown = null; // the entry whose glass is on screen
let serial = 0;

function reset() { stack.length = 0; shown = null; }

/** rgb()/rgba() from getComputedStyle → { hex: '#rrggbb', alpha }. */
export function parseColor(value) {
  const m = /^rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)(?:[,\s/]+([\d.]+%?))?\s*\)$/i.exec(String(value || '').trim());
  if (!m) return null;
  const hex = '#' + [m[1], m[2], m[3]].map(n => Math.min(255, Number(n)).toString(16).padStart(2, '0')).join('');
  const a = m[4] === undefined ? 1 : m[4].endsWith('%') ? parseFloat(m[4]) / 100 : Number(m[4]);
  return { hex, alpha: Math.max(0, Math.min(1, a)) };
}

function rectOf(el) {
  const r = el.getBoundingClientRect();
  return { x: r.left, y: r.top, width: r.width, height: r.height };
}

// The guide and phone search share an opaque native backdrop. Keep video,
// queries and interactive content in WebKit. Never capture the account page.
export function openGuideGlass({ guide, controls }) {
  return openLiveGlass(guide, controls, false);
}

export function openSearchGlass({ overlay, bar }) {
  return openLiveGlass(overlay, bar, true);
}

function openLiveGlass(overlay, controls, search) {
  const { platform, bridge, doc } = env();
  const app = overlay?.closest('.movo-app');
  const layout = search ? controls : controls?.parentElement;
  if (platform !== 'ios' || !app || !layout || !doc || !bridge?.showGuideGlass || !bridge.hideSheetGlass) return () => {};
  const view = doc.defaultView;
  const root = doc.documentElement;
  const id = (search ? 'guide-search-' : 'guide-') + (++serial);
  const attribute = search ? 'data-search-glass' : 'data-guide-glass';
  const rootClass = search ? 'native-search-glass' : 'native-guide-glass';
  const entrance = search ? 'search-grow' : 'intro-arrive';
  let released = false, revision = 0, last = '', timer = 0;
  const deactivate = () => {
    if (!overlay.hasAttribute(attribute)) return;
    overlay.removeAttribute(attribute);
    root.classList.remove(rootClass);
  };
  const hide = () => {
    deactivate();
    if (!last) return;
    last = '';
    revision++;
    Promise.resolve(bridge.hideSheetGlass({ id })).catch(() => {});
  };
  async function syncPanel() {
    if (released) return;
    if (!sheetGlassSupported() || timer || doc.hidden || !overlay.isConnected ||
        (view.visualViewport?.scale || 1) !== 1 || root.classList.contains(ROOT_CLASS) ||
        (search && (!app.classList.contains('layout-phone') || overlay.classList.contains('closing'))) ||
        layout.getAnimations?.().some(a => a.animationName === entrance && a.playState === 'running') ||
        Array.from(app.querySelectorAll('.sheet-backdrop, .confirm-layer, .lock-screen, [aria-modal="true"]'))
          .some(node => node !== overlay)) {
      hide(); return;
    }
    const frame = rectOf(controls);
    if (!Object.values(frame).every(Number.isFinite) || frame.width < 44 || frame.height < 44) {
      hide(); return;
    }
    const style = view.getComputedStyle(controls);
    const palette = view.getComputedStyle(app);
    const data = {
      id, ...frame, radius: search ? frame.height / 2 : parseFloat(style.borderTopLeftRadius || style.borderRadius) || 0,
      dark: app.classList.contains('theme-dark'),
      base: palette.getPropertyValue('--bg').trim(), accent: palette.getPropertyValue('--accent').trim(),
    };
    const key = JSON.stringify(data);
    if (key === last) return;
    last = key;
    const request = ++revision;
    try {
      const result = await bridge.showGuideGlass(data);
      if (request !== revision || released) return;
      if (!result?.shown || !overlay.isConnected) { hide(); return; }
      if (!overlay.hasAttribute(attribute)) {
        overlay.setAttribute(attribute, '');
        root.classList.add(rootClass);
      }
    } catch { if (request === revision) hide(); }
  }
  // During a scroll or rotation keep the solid panel attached to its contents.
  function moving() {
    hide();
    view.clearTimeout(timer);
    timer = view.setTimeout(() => { timer = 0; syncPanel(); }, 90);
  }
  const observer = new view.MutationObserver(syncPanel);
  for (const node of new Set([root, app, overlay.parentElement, overlay])) {
    observer.observe(node, { childList:true, attributes:true, attributeFilter:['class', 'dir', 'data-mode', 'data-expanded'] });
  }
  // Changing the video size also changes the panel's padding. WebKit can
  // settle that padding one frame after the content box has stopped moving.
  const resize = view.ResizeObserver ? new view.ResizeObserver(syncPanel) : null;
  for (const node of new Set([overlay, layout, controls])) resize?.observe(node, { box:'border-box' });
  const arrived = event => { if (event.target === layout) syncPanel(); };
  layout.addEventListener('animationend', arrived);
  layout.addEventListener('animationcancel', arrived);
  const events = [[overlay, 'scroll'], [view, 'resize'], [view.visualViewport, 'resize'], [view.visualViewport, 'scroll']];
  for (const [target, name] of events) target?.addEventListener(name, moving, { passive:true });
  doc.addEventListener('visibilitychange', syncPanel);
  syncPanel();
  return () => {
    released = true;
    observer.disconnect();
    resize?.disconnect();
    layout.removeEventListener('animationend', arrived);
    layout.removeEventListener('animationcancel', arrived);
    view.clearTimeout(timer);
    for (const [target, name] of events) target?.removeEventListener(name, moving);
    doc.removeEventListener('visibilitychange', syncPanel);
    hide();
  };
}

function payload(entry) {
  const view = entry.doc.defaultView;
  const sheet = view.getComputedStyle(entry.sheet);
  const backdrop = view.getComputedStyle(entry.backdrop);
  const dim = parseColor(backdrop.backgroundColor) || { hex: '#000000', alpha: 0 };
  const app = entry.doc.querySelector('.movo-app');
  const appearance = app?.getAttribute('data-appearance');
  const dark = appearance === 'dark' || (appearance === 'system' && app.classList.contains('theme-dark'));
  // A sheet painted only with a gradient reports transparent black. Never tint the glass with that.
  const own = parseColor(sheet.backgroundColor);
  const tint = own && own.alpha > 0 ? own : { hex: dark ? '#1b1c1f' : '#f4f5f8' };
  return {
    id: entry.id, ...rectOf(entry.sheet),
    radius: parseFloat(sheet.borderTopLeftRadius) || 0,
    bottomRadius: parseFloat(sheet.borderBottomLeftRadius) || 0,
    tint: tint.hex, tintAlpha: TINT_ALPHA, dim: dim.hex, dimAlpha: dim.alpha, dark,
  };
}

function setActive(entry, on) {
  const root = entry.doc.documentElement;
  if (on) { entry.backdrop.setAttribute(ACTIVE_ATTR, ''); root.classList.add(ROOT_CLASS); return; }
  entry.backdrop.removeAttribute(ACTIVE_ATTR);
  if (!stack.some(e => e !== entry && e.backdrop.hasAttribute(ACTIVE_ATTR))) root.classList.remove(ROOT_CLASS);
}

function hide(entry) {
  if (shown !== entry) return;
  shown = null;
  setActive(entry, false); // the page and the opaque sheet come back first, over an identical snapshot
  Promise.resolve().then(() => env().bridge.hideSheetGlass?.({ id:entry.id })).catch(() => {});
}

/** Puts the glass behind the topmost settled sheet, and takes it away from every other one. */
function sync() {
  const top = stack[stack.length - 1] || null;
  const want = top && top.captured && top.settled && !top.suspended && !top.retired ? top : null;
  if (shown && shown !== want) hide(shown);
  if (!want || shown === want || want.pending) return;
  want.pending = true;
  Promise.resolve().then(() => env().bridge.showSheetGlass(payload(want))).then(result => {
    want.pending = false;
    if (!result?.shown) { want.retired = true; return; }
    const still = stack[stack.length - 1] === want && want.settled && !want.suspended && !want.retired;
    if (!still) { Promise.resolve().then(() => env().bridge.hideSheetGlass?.({ id:want.id })).catch(() => {}); sync(); return; }
    shown = want;
    setActive(want, true);
  }).catch(() => { want.pending = false; want.retired = true; });
}

function track(entry) {
  const view = entry.doc.defaultView;
  let frame = 0;
  const update = () => {
    frame = 0;
    if (shown !== entry) return;
    Promise.resolve().then(() => env().bridge.updateSheetGlass?.({ id:entry.id, ...rectOf(entry.sheet) })).catch(() => {});
  };
  const schedule = () => { if (!frame) frame = view.requestAnimationFrame(update); };
  const width = view.innerWidth;
  // The snapshot shows the page at the size it was taken; after a rotation or window resize it no longer matches.
  const retire = () => {
    if (entry.retired || entry.released) return;
    entry.retired = true;
    sync();
    Promise.resolve().then(() => env().bridge.releaseSheetBackdrop?.({ id:entry.id })).catch(() => {});
  };
  const resized = () => { if (view.innerWidth !== width) retire(); else schedule(); };
  const preference = new view.MutationObserver(() => { if (!sheetGlassSupported()) retire(); });
  const app = entry.sheet.closest('.movo-app');
  for (const node of [app, entry.doc.documentElement]) {
    if (node) preference.observe(node, { attributes:true, attributeFilter:['class'] });
  }
  const ro = typeof view.ResizeObserver === 'function' ? new view.ResizeObserver(schedule) : null;
  ro?.observe(entry.sheet);
  view.addEventListener('resize', resized);
  view.visualViewport?.addEventListener('resize', schedule);
  return () => {
    if (frame) view.cancelAnimationFrame(frame);
    ro?.disconnect();
    preference.disconnect();
    view.removeEventListener('resize', resized);
    view.visualViewport?.removeEventListener('resize', schedule);
  };
}

/**
 * Registers an open sheet. `reveal()` is called once the page behind it has been captured (or straight away if that
 * is not possible); until then the sheet should stay hidden. Returns { setSuspended(bool), release() }.
 */
export function openSheetGlass({ sheet, backdrop, reveal }) {
  const noop = { setSuspended() {}, release() {} };
  if (!sheetGlassSupported() || !sheet || !backdrop) { reveal?.(); return noop; }
  const { doc, bridge } = env();
  // A deep link can open a sheet before launch finishes. Use its opaque
  // surface instead of pinning a transitional frame under the native glass.
  if (doc.querySelector('#movo-splash, .movo-session-splash')) { reveal?.(); return noop; }
  const entry = { id: `sheet-${++serial}`, sheet, backdrop, doc, captured: false, settled: false, suspended: false, retired: false, pending: false };
  // A sheet opened on top of another: the lower one returns to its opaque look so the capture includes it.
  if (shown) hide(shown);
  stack.push(entry);
  let revealed = false;
  const show = () => { if (revealed) return; revealed = true; reveal?.(); };
  const timer = setTimeout(() => { entry.retired = true; show(); }, CAPTURE_TIMEOUT_MS);
  Promise.resolve().then(() => bridge.captureSheetBackdrop({ id: entry.id })).then(result => {
    if (entry.released) return;
    if (result?.captured && !entry.retired) entry.captured = true; else entry.retired = true;
    clearTimeout(timer); show();
    settle();
  }).catch(() => { entry.retired = true; clearTimeout(timer); show(); });

  let settleTimer = 0;
  const onEnd = (e) => { if (e.target === sheet) finishSettle(); };
  function finishSettle() {
    if (entry.settled || entry.released) return;
    entry.settled = true;
    clearTimeout(settleTimer);
    sheet.removeEventListener('animationend', onEnd);
    sync();
  }
  function settle() {
    if (!entry.captured || entry.released) return;
    if (!canAnimate()) { finishSettle(); return; }
    sheet.addEventListener('animationend', onEnd);
    settleTimer = setTimeout(finishSettle, SETTLE_FALLBACK_MS);
  }
  const untrack = track(entry);

  return {
    setSuspended(value) {
      if (entry.suspended === !!value) return;
      entry.suspended = !!value;
      sync();
    },
    release() {
      if (entry.released) return;
      entry.released = true;
      clearTimeout(timer); clearTimeout(settleTimer);
      sheet.removeEventListener('animationend', onEnd);
      untrack();
      hide(entry);
      const i = stack.indexOf(entry);
      if (i >= 0) stack.splice(i, 1);
      Promise.resolve().then(() => bridge.releaseSheetBackdrop?.({ id: entry.id })).catch(() => {});
      sync(); // the sheet underneath, if any, takes the glass back
    },
  };
}
