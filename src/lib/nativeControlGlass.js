// WKWebView owns interaction, focus and accessibility. UIKit gets visible frames,
// never field contents, placeholders, account names, button text or screen captures.
// Only the five fixed Wallet filter titles are mirrored as native button titles.
const FILTER = '.wallet-chip-bar > .chip-row > button[data-chip]';
const FIELD = 'input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]):not([type="file"]):not([type="range"]), textarea, select, [contenteditable="true"], [role="textbox"]';
const PLACEHOLDER = '.skeleton-line, .skeleton-figure';
const SELECTOR = [FILTER, FIELD, PLACEHOLDER, 'button', '[role="button"]', '.confirm-dialog'].join(',');
const SKIP = '[hidden], [inert], [aria-hidden="true"], [aria-disabled="true"], .bottom-nav, .native-chrome .screen-header, .native-chrome .home-header';
const LIMIT = 64;
const ATTR = 'data-native-filter';

function measure(node, pressed, view) {
  if (node.disabled || node.closest(SKIP)) return null;
  const track = node.matches('.toggle') && node.querySelector('.toggle-track');
  const target = track || node;
  const box = target.getBoundingClientRect();
  const viewport = view.visualViewport;
  const x = box.left - (viewport?.offsetLeft || 0);
  const y = box.top - (viewport?.offsetTop || 0);
  const { width, height } = box;
  if (![x, y, width, height].every(Number.isFinite) || width < 8 || height < 6 || x < 0 || y < 0 ||
      x + width > (viewport?.width || view.innerWidth) || y + height > (viewport?.height || view.innerHeight)) return null;
  const style = view.getComputedStyle(target);
  if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') return null;
  // A fixed toolbar, popover, or a clipped scroll container can cover a control.
  const doc = node.ownerDocument;
  if (doc.elementFromPoint) {
    const hit = doc.elementFromPoint(x + width / 2, y + height / 2);
    if (!node.contains(hit) && !(node.matches(PLACEHOLDER) && hit?.contains(node))) return null;
  }
  const radius = Math.min(width / 2, height / 2, parseFloat(style.borderTopLeftRadius) || 10);
  const rect = { x, y, width, height, radius, pressed: pressed === node };
  if (node.matches(FILTER) && !node.childElementCount && node.textContent.trim()) {
    return { ...rect, kind:'filter', title:node.textContent.trim(), font:parseFloat(style.fontSize) || 12, selected:node.getAttribute('aria-pressed') === 'true' };
  }
  const kind = track ? 'switch' : node.matches(FIELD) ? 'field' : node.matches(PLACEHOLDER) ? 'placeholder'
    : node.matches('.confirm-dialog') ? 'dialog' : 'button';
  return { ...rect, kind };
}

export function startControlGlass(bridge) {
  const doc = document;
  const root = doc.documentElement;
  const view = doc.defaultView;
  let frame = 0, timer = 0, revision = 0, last = '', stopped = false, pressed = null;
  let filters = [];
  const restore = () => {
    for (const el of filters) el.removeAttribute(ATTR);
    filters = [];
  };
  function clear() {
    restore();
    if (!last) return;
    last = '';
    revision++;
    Promise.resolve(bridge.setControlGlass({ controls:[] })).catch(() => {});
  }
  function render() {
    frame = 0;
    if (stopped || timer) return;
    const app = doc.querySelector('.movo-app.glass-on');
    if (!app || !root.classList.contains('ios-control-glass') || root.classList.contains('ios-reduce-transparency') ||
        doc.hidden || (view.visualViewport?.scale || 1) !== 1) { clear(); return; }
    const layers = app.querySelectorAll('.sheet-backdrop, .confirm-layer');
    const scope = layers[layers.length - 1] || app;
    if (scope.matches('[data-glass-capture], .closing') || scope.querySelector('.sheet.dragging')) { clear(); return; }
    const controls = [], next = [];
    for (const node of scope.querySelectorAll(SELECTOR)) {
      const item = measure(node, pressed, view);
      if (!item) continue;
      if (item.kind === 'filter') next.push(node);
      controls.push(item);
      if (controls.length === LIMIT) break;
    }
    if (!controls.length) { clear(); return; }
    const payload = { dark:app.classList.contains('theme-dark'), controls };
    const key = JSON.stringify(payload);
    if (key === last && next.every((el,i) => el === filters[i])) return;
    if (next.length !== filters.length || next.some((el,i) => el !== filters[i])) restore();
    last = key;
    const request = ++revision;
    Promise.resolve(bridge.setControlGlass(payload)).then(result => {
      if (stopped || request !== revision) return;
      if (!result?.shown) { restore(); return; }
      filters = next;
      for (const el of filters) el.setAttribute(ATTR, '');
    }).catch(() => { if (request === revision) restore(); });
  }
  function schedule() {
    if (!stopped && !timer && !frame) frame = view.requestAnimationFrame(render);
  }
  function moving() {
    clear();
    view.clearTimeout(timer);
    timer = view.setTimeout(() => { timer = 0; schedule(); }, 90);
  }
  function press(event) {
    pressed = event.type === 'pointerdown' ? event.target.closest?.(SELECTOR) : null;
    schedule();
  }
  function visibility() { if (doc.hidden) clear(); else schedule(); }
  const observer = new view.MutationObserver(schedule);
  observer.observe(root, { subtree:true, childList:true, characterData:true, attributes:true,
    attributeFilter:['class','aria-pressed','aria-disabled','aria-hidden','disabled','hidden','inert','data-glass-capture','data-glass-active'] });
  const resize = view.ResizeObserver ? new view.ResizeObserver(schedule) : null;
  resize?.observe(doc.body);
  const events = [
    [doc, 'scroll', moving], [view, 'resize', moving], [view.visualViewport, 'resize', moving],
    [view.visualViewport, 'scroll', moving], [doc, 'pointerdown', press], [doc, 'pointerup', press],
    [doc, 'pointercancel', press], [doc, 'visibilitychange', visibility], [doc, 'transitionend', schedule],
    [doc, 'animationend', schedule], [doc, 'focusin', schedule], [doc, 'focusout', schedule],
  ];
  for (const [target, name, listener] of events) target?.addEventListener(name, listener, { capture:true, passive:true });
  schedule();
  return () => {
    stopped = true;
    observer.disconnect();
    resize?.disconnect();
    for (const [target, name, listener] of events) target?.removeEventListener(name, listener, true);
    view.cancelAnimationFrame(frame);
    view.clearTimeout(timer);
    clear();
  };
}
