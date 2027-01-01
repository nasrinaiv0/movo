// Only fixed interface controls cross this bridge. WebKit owns events and accessibility.
// Never read input values, messages, drafts or notices.
import { t as tr } from './i18n';
import { iconPng } from './nativeIcon';
import { FACE, FORM_CONTROLS, SYSTEM_CONTROLS, settingsControl, typeSample } from './nativeSettingsControls';
import { MOVO_FINANCIAL_SUGGESTIONS, CHAT_SHORTCUT_LABELS } from './movoPrompts';

const FILTER = '.wallet-chip-bar > .chip-row > button[data-chip]';
const ACCOUNT = [
  ['.movo-intro .intro-options > button.intro-signup', 'signup'],
  ['.movo-intro .intro-options > button.intro-signin', 'signin'],
  ['.auth-card .auth-providers > button.auth-apple', 'apple'],
  ['.auth-card .auth-providers > button.auth-google', 'google'],
  ['.auth-card .auth-form:not(.auth-code-form) > button.auth-submit', 'email'],
];
// NasrinAI's own buttons (owner, 2026-12-22). The message field stays a web text field: iOS already draws its caret,
// selection and keyboard, and its text must never reach this bridge.
const CHAT = [
  ['.movo-ai-suggestions > button', 'suggestion'],
  ['.movo-ai-composer .movo-ai-shortcuts > button', 'shortcut'],
  ['.movo-ai-composer-bar > button.movo-ai-send', 'send'],
  ['.movo-ai-composer-bar > button.movo-ai-circle', 'circle'],
];
const COMPOSER = '.movo-ai-composer';
const MAX_CONTROLS = 20; // ControlGlass.swift refuses more
const SHORTCUT_FADE = 28; // the row fades out over its last 28px (App.css)
const selectorOf = list => list.map(([selector]) => selector);
const SELECTOR = [FILTER, ...selectorOf(ACCOUNT), ...selectorOf(CHAT)].join(',');
const ALL_CONTROLS = SELECTOR + ',' + FORM_CONTROLS;
const SKIP = '[hidden], [inert], [aria-hidden="true"], [aria-disabled="true"]';
const FILTER_ATTR = 'data-native-filter';
const ACTION_ATTR = 'data-native-action';

// Wait for the screen, form and button row to finish entering. The looping
// Welcome artwork is a sibling, so it never delays the buttons.
function entering(nodes, app) {
  const parents = new Set();
  for (const node of nodes) {
    for (let parent = node.parentElement; parent && parent !== app && !parents.has(parent); parent = parent.parentElement) {
      parents.add(parent);
      if (parent.getAnimations?.().some(animation => animation.playState === 'running' &&
          animation.effect?.getTiming().iterations !== Infinity)) return true;
    }
  }
  return false;
}

const palette = (node, view) => {
  const style = view.getComputedStyle(node.closest('.movo-app'));
  return { fill:style.getPropertyValue('--accent').trim(), ink:style.getPropertyValue('--on-accent').trim() };
};

/** One of NasrinAI's fixed buttons, or null while it is loading, wrapped, faded, clipped or partly covered. */
function chatControl(node, kind, frame, view) {
  const { x, y, width, height, font } = frame;
  const doc = node.ownerDocument;
  // The composer and the bars float over the conversation, so check the edges as well as the centre.
  if (doc.elementFromPoint && [y + 2, y + height - 2].some(edge => !node.contains(doc.elementFromPoint(x + width / 2, edge)))) return null;
  if (!node.querySelector('svg')) return null;
  const glyph = view.getComputedStyle(node.closest('.movo-app')).getPropertyValue('--accent-ink').trim();
  const item = { ...frame, kind, glyph, enabled:!node.disabled };
  if (kind === 'send') return { ...item, title:tr('Send message'), ...palette(node, view) };
  if (kind === 'circle') return { ...item, title:tr('NasrinAI'), selected:node.getAttribute('aria-pressed') === 'true' };
  const title = node.textContent.trim();
  if (kind === 'suggestion') {
    if (!MOVO_FINANCIAL_SUGGESTIONS.some(({ label }) => tr(label) === title)) return null;
    // One wrapped row at a large text size keeps the whole list in WebKit, so the rows never look mixed.
    const wrapped = Array.from(node.parentElement.children).some(row => (row.querySelector('span')?.getBoundingClientRect().height || 0) > font * 2);
    return wrapped ? null : { ...item, title };
  }
  if (!CHAT_SHORTCUT_LABELS.some(label => tr(label) === title)) return null;
  const row = node.parentElement.getBoundingClientRect();
  const rtl = view.getComputedStyle(node.parentElement).direction === 'rtl';
  const start = row.left + (rtl ? SHORTCUT_FADE : 0), end = row.right - (rtl ? 0 : SHORTCUT_FADE);
  const box = node.getBoundingClientRect();
  return box.left < start - 1 || box.right > end + 1 ? null : { ...item, title };
}

function measure(node, pressed, view) {
  const form = node.matches(FORM_CONTROLS);
  const chat = CHAT.find(([selector]) => node.matches(selector))?.[1];
  if (form ? node.closest('[hidden], [inert], [aria-hidden="true"]') :
    (node.disabled && !chat) || node.closest(SKIP)) return null;
  const box = node.getBoundingClientRect();
  const viewport = view.visualViewport;
  const x = box.left - (viewport?.offsetLeft || 0);
  const y = box.top - (viewport?.offsetTop || 0);
  const { width, height } = box;
  if (![x, y, width, height].every(Number.isFinite) || width < 8 || height < 6 || x < 0 || y < 0 ||
      x + width > (viewport?.width || view.innerWidth) || y + height > (viewport?.height || view.innerHeight)) return null;
  const style = view.getComputedStyle(node);
  if (style.display === 'none' || style.visibility === 'hidden' || (style.opacity === '0' && !node.hasAttribute(FACE))) return null;
  // A fixed toolbar, popover, or a clipped scroll container can cover a control.
  const doc = node.ownerDocument;
  if (doc.elementFromPoint) {
    const hit = doc.elementFromPoint(x + width / 2, y + height / 2);
    if (!node.contains(hit)) return null;
  }
  const frame = { x, y, width, height, font:parseFloat(style.fontSize) || 14, pressed: pressed === node };
  if (form) {
    // Leave focus rings and any clipped or obscured controls in the web view.
    if (node.contains(doc.activeElement) && doc.activeElement.matches(':focus-visible')) return null;
    if (doc.elementFromPoint && [y + 3, y + height - 3].some(edge =>
      !node.contains(doc.elementFromPoint(x + width / 2, edge)))) return null;
    return settingsControl(node, frame, pressed, view);
  }
  if (node.matches(FILTER)) {
    if (node.childElementCount) return null;
    const title = node.textContent.trim();
    if (!title || title.length > 80) return null;
    return { ...frame, kind:'filter', title, selected:node.getAttribute('aria-pressed') === 'true' };
  }
  if (chat) return chatControl(node, chat, frame, view);
  const kind = ACCOUNT.find(([selector]) => node.matches(selector))?.[1];
  if (!kind) return null;
  const title = kind === 'email' ? tr('Email me a code') : kind === 'signup' ? tr('Sign up')
    : kind === 'signin' ? tr('Sign in') : tr('Continue with {brand}');
  // Leave loading, wrapping, or differently labelled actions wholly in WebKit.
  if (node.textContent.trim() !== title.replace('{brand}', '').trim() || height > 2 * frame.font + 30) return null;
  if (kind === 'email') {
    return { ...frame, kind, title, ...palette(node, view) };
  }
  const svg = node.querySelector('svg');
  return svg ? { ...frame, kind, title } : null;
}

export function startControlGlass(bridge) {
  const doc = document;
  const root = doc.documentElement;
  const view = doc.defaultView;
  let frame = 0, timer = 0, revision = 0, last = '', stopped = false, pressed = null;
  let mirrored = [];
  const restore = () => {
    for (const el of mirrored) {
      el.removeAttribute(FILTER_ATTR);
      el.removeAttribute(ACTION_ATTR);
      el.removeAttribute(FACE);
    }
    mirrored = [];
  };
  function clear() {
    revision++;
    restore();
    if (!last) return;
    last = '';
    Promise.resolve(bridge.setControlGlass({ controls:[] })).catch(() => {});
  }
  async function render() {
    frame = 0;
    if (stopped || timer) return;
    const app = doc.querySelector('.movo-app');
    const native = root.classList.contains('ios-native-controls');
    const glass = app?.classList.contains('glass-on') && !root.classList.contains('ios-reduce-transparency') &&
      !root.classList.contains('ios-increase-contrast');
    if (!app || !root.classList.contains('ios-control-glass') || (!glass && !native) ||
        doc.hidden || (view.visualViewport?.scale || 1) !== 1 ||
        app.querySelector('.confirm-layer, [aria-modal="true"]:not(.movo-intro, .sheet), .search-overlay, .log-prompt')) {
      clear(); return;
    }
    const stack = app.querySelectorAll('.sheet-backdrop');
    const sheet = stack[stack.length - 1];
    if (sheet && (!native || !sheet.querySelector('.sheet:not(.dragging, .closing)'))) { clear(); return; }
    const scope = sheet || app.querySelector('.movo-intro, .auth-card') || app;
    const forms = glass ? FORM_CONTROLS : SYSTEM_CONTROLS;
    const selector = sheet || !glass ? forms : native ? ALL_CONTROLS : SELECTOR;
    const nodes = scope.querySelectorAll(selector);
    watchComposer(scope.querySelector(COMPOSER));
    if (!nodes.length || entering(nodes, app)) { clear(); return; }
    const controls = [], next = [];
    for (const node of nodes) {
      const item = measure(node, pressed, view);
      if (!item) continue;
      next.push(node);
      controls.push(item);
    }
    if (!controls.length || controls.length > MAX_CONTROLS) { clear(); return; }
    const payload = { dark:app.classList.contains('theme-dark'), rtl:app.dir === 'rtl', controls };
    const key = JSON.stringify(payload);
    const sameNodes = next.length === mirrored.length && next.every((el,i) => el === mirrored[i]);
    if (key === last && sameNodes) return;
    if (!sameNodes) restore();
    const request = ++revision;
    try {
      // Reuse the existing MOVO glyphs and original full-colour Google mark.
      // Leave the web buttons alone until every icon and title is ready.
      const artwork = [];
      controls.forEach((item, i) => {
        if (['filter','email','switch','slider','swatch','segments'].includes(item.kind)) return;
        if (item.kind === 'sample') { item.icon = typeSample(next[i]); return; }
        artwork.push(iconPng(next[i].querySelector('svg'), item.kind === 'google').then(icon => { item.icon = icon; }));
      });
      if (artwork.length) await Promise.all(artwork);
      if (request !== revision || stopped) return;
      if (controls.some(item => 'icon' in item && !item.icon) || next.some(el => !el.isConnected)) { clear(); return; }
      last = key;
      const result = await bridge.setControlGlass(payload);
      if (request !== revision || stopped) return;
      if (!result?.shown) { last = ''; restore(); return; }
      mirrored = next;
      mirrored.forEach((el, i) => el.setAttribute(el.matches(FORM_CONTROLS) ? FACE :
        controls[i].kind === 'filter' ? FILTER_ATTR : ACTION_ATTR, ''));
    } catch { if (request === revision) clear(); }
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
    const control = event.type === 'pointerdown' ? event.target.closest?.(ALL_CONTROLS) : null;
    // A segment holds its own button. Other buttons must not trigger layout reads.
    const next = control ? event.target.closest('button') || control : null;
    if (next === pressed) return;
    pressed = next;
    schedule();
  }
  function visibility() { if (doc.hidden) clear(); else schedule(); }
  const observer = new view.MutationObserver(schedule);
  observer.observe(root, { subtree:true, childList:true, characterData:true, attributes:true,
    attributeFilter:['class','aria-pressed','aria-checked','aria-current','aria-selected','aria-disabled','aria-hidden',
      'disabled','hidden','inert','aria-modal','dir','data-ios-level','data-ios-switch','data-ios-preview'] });
  // The native header, side rail and text scale can change without a window resize.
  // Observe their variables on the root only, never every animated inline style.
  const insets = new view.MutationObserver(schedule);
  insets.observe(root, { attributes:true, attributeFilter:['style'] });
  const resize = view.ResizeObserver ? new view.ResizeObserver(schedule) : null;
  resize?.observe(doc.body);
  // The message box grows as someone types, which moves the shortcuts above it without any other change to the page.
  let composer = null;
  function watchComposer(next) {
    if (next === composer) return;
    if (composer) resize?.unobserve(composer);
    composer = next;
    if (composer) resize?.observe(composer);
  }
  const events = [
    [doc, 'scroll', moving], [view, 'resize', moving], [view.visualViewport, 'resize', moving],
    [view.visualViewport, 'scroll', moving], [doc, 'pointerdown', press], [doc, 'pointerup', press],
    [doc, 'pointercancel', press], [doc, 'visibilitychange', visibility], [doc, 'transitionend', schedule],
    [doc, 'transitioncancel', schedule], [doc, 'animationend', schedule], [doc, 'animationcancel', schedule],
    [doc, 'focusin', schedule], [doc, 'focusout', schedule],
  ];
  for (const [target, name, listener] of events) target?.addEventListener(name, listener, { capture:true, passive:true });
  schedule();
  return () => {
    stopped = true;
    observer.disconnect();
    insets.disconnect();
    resize?.disconnect();
    for (const [target, name, listener] of events) target?.removeEventListener(name, listener, true);
    view.cancelAnimationFrame(frame);
    view.clearTimeout(timer);
    clear();
  };
}
