import { Capacitor } from '@capacitor/core';
import { isNativeApp } from './platform';
import { MovoNative } from './native';
import { applyIosInterface } from './iosInterface';
import { syncLaunchClock } from './systemBars';
import { iconPng, ICON_TIMEOUT_MS, TAB_ICON_PX, TAB_PLUS_MARK } from './nativeIcon';

export { ICON_TIMEOUT_MS, ORB_PX, iconMarkup } from './nativeIcon';

/*
 * iOS app: the native Liquid Glass top bar and dock mirror the web app's own header and dock.
 * The web header and dock still render (hidden by `.native-chrome` CSS), so screens need no changes: this module
 * reads their title, buttons, badges and icons from the page, sends them to MovoNative.setChrome, and turns native
 * taps back into clicks on the same web buttons. While a sheet or dialog is open, both bars step aside.
 */

// Each new screen is mirrored once more after it appears, even when its payload looks unchanged. iOS acceptance
// (main, 2026-12-04) caught the web view on Appearance while the native bar still showed Menu (no Back): whichever
// update was missed or lost, this resend restores the bar within a moment.
export const CONFIRM_MS = 700;
// The longest one update may hold the next: icon deadline plus a generous native round trip.
export const SYNC_DEADLINE_MS = ICON_TIMEOUT_MS + 3000;
let nextBackTarget = 0;
// Both bars away and no softened edge: the web header and dock draw their own.
const NO_CHROME = { top: { hidden: true, edge: 'none' }, dock: { hidden: true } };

/** Home's header stays in place while the page scrolls: the picture header always, the plain one where App.css pins it. */
const pinned = header => !!header.closest('.home-hero-block, .home-hero') || getComputedStyle(header).position === 'sticky';

/** What the native bars should show, read from the current page. Pure apart from the DOM, so it is unit-tested. */
export function readChrome(doc = document) {
  const header = doc.querySelector('main.screen .screen-header');
  const isHome = !!header?.classList.contains('home-header');
  // A page shown beside its list before anything was opened has nowhere to go back to.
  const back = header?.closest('[data-preview]') ? null : header?.querySelector('.back-button') || null;
  const actionButtons = header ? Array.from(header.querySelectorAll(isHome ? '.header-action-buttons button' : '.header-actions .round-button')) : [];
  const fallbackActions = header && !isHome && !actionButtons.length ? Array.from(header.querySelectorAll('.header-actions > button')) : [];
  const actions = actionButtons.length ? actionButtons : fallbackActions;
  const rail = doc.querySelector('nav.side-nav');
  const navItems = Array.from(doc.querySelectorAll(rail ? 'nav.side-nav button' : 'nav.bottom-nav .nav-item'));
  // A partially open display uses the WebView's pane-local controls. Full-window
  // bars could straddle the hinge or mask the controls on the other side.
  const segmented = !!doc.querySelector('.movo-app.layout-pane');
  // Launch, sign-in, lock, setup and other full dialogs hide the bars at once, so no ghost image survives them.
  // An ordinary sheet (transaction details, pickers) lets them fade with its own motion instead of blinking out,
  // and from the moment it starts closing the bars fade back in step with it (Build 1.0.25 feedback). Taps and
  // VoiceOver leave the bars immediately either way; the native side applies `transition` only to the alpha.
  const launching = !!doc.querySelector('#movo-splash, .movo-session-splash');
  const hardOverlay = segmented || launching || !!doc.querySelector('[aria-modal="true"]:not(:is(.sheet, .floating-actions)), .search-overlay, .log-prompt');
  const sheetOverlay = !!doc.querySelector('[aria-modal="true"]:is(.sheet, .floating-actions):not(.closing)');
  const overlay = hardOverlay || sheetOverlay;
  // iPhone Duo with a list beside its detail: the top bar belongs to the page, which has one physical half.
  const columns = doc.querySelector('.movo-app.has-columns');
  const half = !columns ? undefined : columns.classList.contains('list-first') === (columns.getAttribute('dir') === 'rtl') ? 'left' : 'right';
  const transition = hardOverlay ? 'instant' : 'fade';
  return {
    overlay,
    transition,
    appearance: doc.querySelector('.movo-app')?.getAttribute('data-appearance'),
    top: {
      hidden: overlay || !header,
      half,
      // UIKit softens everything under its bar, and nothing on the page can rise above that. A pinned Home header (its
      // own blur or picture lies behind the mascot) therefore goes without, and so does a loading screen, where the
      // softened edge showed as a pale strip behind the clock.
      edge: !header || launching ? 'none' : !isHome ? undefined : pinned(header) ? 'none' : 'scroll',
      title: isHome ? '' : (header?.querySelector('h1')?.textContent || '').trim(),
      back: !!back,
      backLabel: back?.getAttribute('aria-label') || 'Back',
      backDisabled: !!back && (back.disabled || back.getAttribute('aria-disabled') === 'true'),
      backSvg: back?.querySelector('svg') || null,
      // Older native bars interpret primary as a filled circle. Keep every action plain.
      actions: actions.map(b => ({ disabled: b.disabled || b.getAttribute('aria-disabled') === 'true', label: b.getAttribute('aria-label') || b.textContent.trim(), dot: !!b.querySelector('.red-dot'), pulse: b.dataset.bellPulse, primary: false, svg: b.querySelector('svg') })),
    },
    dock: {
      // Hidden during setup too: the web nav is locked (App.js setupDone) until the Terms are accepted.
      hidden: overlay || !navItems.length || !!doc.querySelector('nav.bottom-nav.is-locked, nav.side-nav.is-locked'),
      placement: !rail ? 'bottom' : rail.closest('.rail-left') ? 'left' : rail.closest('.layout-right-rail') ? 'right' : 'leading',
      direction: doc.querySelector('.movo-app')?.getAttribute('dir') || doc.documentElement.dir || 'ltr',
      active: navItems.findIndex(b => b.classList.contains('nav-active') || b.classList.contains('active')),
      tabs: navItems.map(b => ({ disabled: b.disabled || b.getAttribute('aria-disabled') === 'true', label: b.getAttribute('aria-label') || b.getAttribute('title') || b.textContent.trim(), badge: !!b.querySelector('.nav-badge'), original: b.classList.contains('nav-center') || b.dataset.navTarget === 'NasrinAI', quickAdd: b.classList.contains('nav-center'), svg: b.querySelector('svg'), svgActive: b.querySelector('svg.nav-glyph-on') })),
    },
    buttons: { back, actions, tabs: navItems },
  };
}

/** Normalise any CSS colour (rgb(), named, #abc) to #rrggbb for the native side. */
function toHex(color) {
  if (!color) return undefined;
  if (/^#[0-9a-f]{6}$/i.test(color)) return color;
  try {
    const ctx = document.createElement('canvas').getContext('2d');
    if (!ctx) return undefined;
    ctx.fillStyle = '#000000'; ctx.fillStyle = color;
    return /^#[0-9a-f]{6}$/i.test(ctx.fillStyle) ? ctx.fillStyle : undefined;
  } catch { return undefined; }
}

/** Start mirroring. Returns a stop function. Does nothing outside the iOS app. */
export function startNativeChrome() {
  // Only iOS installs native Liquid Glass bars. Android must retain the web header and dock.
  if (!isNativeApp() || Capacitor.getPlatform() !== 'ios' || typeof document === 'undefined') return () => {};
  const root = document.documentElement;
  let stopped = false;
  let generation = 0;
  let buttons = { back: null, actions: [], tabs: [] };
  const backTargets = new WeakMap();
  let activeBackTarget;
  let timer = 0; let last = '';
  let iconRetries = 0; // syncs repeated only because artwork missed ICON_TIMEOUT_MS; reset by any page change
  let recoveryAttempts = 0;
  let retryAt = 0;
  const restoreWebChrome = () => {
    // WKWebView can finish loading before the plugin is ready. Keep real web
    // controls during the handoff and retry even if the page stays unchanged.
    if (recoveryAttempts < 3) {
      recoveryAttempts += 1;
      retryAt = Date.now() + CONFIRM_MS * recoveryAttempts;
    }
    last = '';
    buttons = { back: null, actions: [], tabs: [] };
    activeBackTarget = undefined;
    root.classList.remove('native-chrome');
    MovoNative.setChrome(NO_CHROME).catch(() => {});
  };

  // One update at a time. Superseding an update that is still drawing its icons let a page that never settles
  // (live content, changing artwork) cancel every update before it was sent, stranding the bar on an old screen
  // (iOS acceptance on #378, 2026-12-04). Now the update in flight is always sent, then one more reads the latest page.
  let inFlight = false; let pending = false;
  const sync = async () => {
    if (stopped) return;
    if (inFlight) { pending = true; return; }
    inFlight = true;
    let release = 0;
    // A native call that never answers must not hold every later update; its late reply is ignored (generation).
    const timeout = new Promise(done => {
      release = setTimeout(() => {
        if (!stopped) { ++generation; restoreWebChrome(); }
        done();
      }, SYNC_DEADLINE_MS);
    });
    try { await Promise.race([syncOnce(), timeout]); } finally {
      clearTimeout(release);
      inFlight = false;
      if (pending && !stopped) { pending = false; schedule(); }
    }
  };
  const syncOnce = async () => {
    if (stopped) return;
    const current = ++generation;
    const screen = document.querySelector('main.screen');
    const state = readChrome(document);
    syncLaunchClock();
    const backTarget = state.top.back && screen ? backTargets.get(screen) ?? String(++nextBackTarget) : undefined;
    if (backTarget) backTargets.set(screen, backTarget);
    const app = document.querySelector('.movo-app');
    if (app !== accentSource) {
      accentObserver.disconnect();
      accentSource = app;
      if (app) accentObserver.observe(app, { attributeFilter: ['style'] });
    }
    const styles = getComputedStyle(app || document.body);
    const dark = !!document.querySelector('.theme-dark') || root.classList.contains('theme-dark');
    const orb = { fill: toHex(styles.getPropertyValue('--accent').trim()) || '#10a866', ink: toHex(styles.getPropertyValue('--on-accent').trim()) || '#ffffff' };
    // The Plus is coloured like the other icons and in the accent while selected. UIKit's bottom bar colours its own
    // icons (black or white on iOS 26), so there the Plus is a template too; the wide rail copies the web colour.
    const quickAddButton = state.buttons.tabs.find(b => b.classList.contains('nav-center'));
    const quickAddInk = quickAddButton ? toHex(getComputedStyle(quickAddButton.querySelector('.quick-add-glyph') || quickAddButton).color) : undefined;
    const ink = toHex(styles.getPropertyValue('--accent-ink').trim()) || orb.fill;
    const bottom = state.dock.placement === 'bottom';
    const quickAddPaint = { ink: quickAddInk || ink, ...(bottom && { mark: TAB_PLUS_MARK }) };
    const tabSize = bottom ? TAB_ICON_PX : undefined;
    // Don't rasterize the dock underneath the first-run guide or an overlay.
    const visibleTabs = state.dock.hidden ? [] : state.dock.tabs;
    const [backIcon, actionIcons, tabIcons, activeIcons] = await Promise.all([
      iconPng(state.top.backSvg),
      Promise.all(state.top.actions.map(a => iconPng(a.svg))),
      Promise.all(visibleTabs.map(t => iconPng(t.svg, t.original, t.quickAdd ? quickAddPaint : t.original ? orb : undefined, tabSize))),
      // The active tab shows the same filled glyph as the web dock.
      Promise.all(visibleTabs.map(t => (t.original || !t.svgActive ? undefined : iconPng(t.svgActive, false, undefined, tabSize)))),
    ]);
    const payload = {
      theme: state.appearance === 'system' && root.classList.contains('ios-system-appearance') ? 'system' : dark ? 'dark' : 'light',
      // The iOS dock tints its active tab with this colour: the plan colour (platinum / gold, a solid tone because the
      // native bar cannot draw the web gradient) when the navigation follows the plan, else the app accent.
      accent: toHex(styles.getPropertyValue('--nav-tier').trim() || styles.getPropertyValue('--accent').trim() || '#10a866'),
      // The page's colour fills in behind the native title once rows scroll under it.
      top: { ink, page: toHex(styles.getPropertyValue('--bg').trim()), transition: state.transition, hidden: state.top.hidden, half: state.top.half, edge: state.top.edge, title: state.top.title, back: state.top.back, backLabel: state.top.backLabel, backDisabled: state.top.backDisabled, backTarget, backIcon, actions: state.top.actions.map((a, i) => ({ disabled: a.disabled, label: a.label, dot: a.dot, pulse: a.pulse, primary: a.primary, icon: actionIcons[i] })) },
      dock: { ...state.dock, transition: state.transition, tabs: state.dock.tabs.map((t, i) => ({ disabled: t.disabled, label: t.label, badge: t.badge, original: t.original && !(bottom && t.quickAdd), icon: tabIcons[i], iconActive: activeIcons[i] })) },
    };
    if (stopped || current !== generation) return;
    // An icon-only tab has no visible label to fall back to. Keep MOVO's web
    // buttons available until a complete set can replace them in UIKit.
    if (visibleTabs.some((t, i) => t.svg && !tabIcons[i])) {
      restoreWebChrome();
      return;
    }
    const missingIcon = (state.top.backSvg && !backIcon)
      || state.top.actions.some((a, i) => a.svg && !actionIcons[i])
      || visibleTabs.some((t, i) => !t.original && t.svgActive && !activeIcons[i]);
    if (missingIcon && iconRetries < 3) { iconRetries += 1; schedule(true); }
    // System mode keeps UIKit unspecified, but a resolved light/dark change must refresh its semantic colors.
    const key = JSON.stringify({ ...payload, segmented: !!document.querySelector('.movo-app.layout-pane'), resolvedTheme: dark ? 'dark' : 'light' });
    // React can replace equivalent controls without changing their mirrored payload.
    if (key === last) { buttons = state.buttons; return; }
    try {
      // UIKit can receive a Back tap as soon as it draws the button, before this promise resolves.
      activeBackTarget = backTarget;
      const settings = await MovoNative.setChrome(payload);
      if (!stopped && current === generation && settings?.supportsSystemAppearance === true) applyIosInterface(settings, root);
      if (!stopped && current === generation) {
        buttons = state.buttons;
        last = key;
        recoveryAttempts = 0;
        retryAt = 0;
        root.classList.toggle('native-chrome', !document.querySelector('.movo-app.layout-pane'));
      }
    } catch {
      if (!stopped && current === generation) restoreWebChrome();
    }
  };
  // Coalesce bursts without pushing the deadline back indefinitely. Animated
  // descendants and live financial content can mutate continuously while the
  // native header must still reflect a newly mounted screen.
  // A slow icon retry never delays a real page change: a mutation replaces it with the short timer.
  let timerIsRetry = false;
  const schedule = (iconRetry = false) => {
    if (!iconRetry) iconRetries = 0;
    if (stopped) return;
    if (timer && (iconRetry || !timerIsRetry)) return;
    clearTimeout(timer);
    timerIsRetry = iconRetry;
    timer = setTimeout(() => { timer = 0; timerIsRetry = false; sync(); }, iconRetry ? 1000 : 50);
  };

  let shown = document.querySelector('main.screen'); // the screen element the last confirmation saw (keyed per view)
  const confirm = setInterval(() => {
    if (stopped || document.hidden) return;
    const main = document.querySelector('main.screen');
    if (main === shown && !(retryAt && Date.now() >= retryAt)) return;
    retryAt = 0;
    shown = main; last = ''; schedule();
  }, CONFIRM_MS);

  // Accent changes update inline tokens. Ignore the animated styles of descendants.
  let accentSource;
  const accentObserver = new MutationObserver(() => schedule());
  const observer = new MutationObserver(() => schedule());
  observer.observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true, attributeFilter: ['class', 'dir', 'aria-label', 'aria-current', 'aria-modal', 'disabled', 'aria-disabled', 'data-appearance', 'data-bell-pulse'] });
  // UIKit has already highlighted the tapped tab. Clear the last payload so an unchanged page is sent again and
  // the highlight returns to the real tab.
  const refuse = () => { last = ''; schedule(); };
  const tap = MovoNative.addListener('chromeTap', ({ kind, index, label, backTarget }) => {
    if (stopped) return;
    // A native event can arrive during a screen/rail replacement. Never route
    // a positional event to a different or no-longer-current web control.
    const live = readChrome(document);
    if (live.overlay || (kind === 'tab' ? live.dock.hidden : live.top.hidden)) { refuse(); return; }
    if (kind === 'back' && typeof backTarget === 'string') {
      const screen = document.querySelector('main.screen');
      if (backTarget === activeBackTarget && backTarget === backTargets.get(screen)
        && label === live.top.backLabel && !live.top.backDisabled) live.buttons.back?.click();
      else refuse();
      return;
    }
    const select = b => kind === 'back' ? b.back : kind === 'action' ? b.actions[index] : kind === 'tab' ? b.tabs[index] : null;
    const current = select(live.buttons);
    // After a slow update the mirrored buttons are forgotten, but UIKit's bar stays on screen until iOS catches up.
    // A tab is known by its name (checked below), so it still opens; page actions wait for a fresh mirror.
    const forgotten = kind === 'tab' && !buttons.tabs.length && typeof label === 'string';
    const target = forgotten ? current : select(buttons);
    const expectedLabel = kind === 'back' ? live.top.backLabel : kind === 'action' ? live.top.actions[index]?.label : kind === 'tab' ? live.dock.tabs[index]?.label : undefined;
    if (!target?.isConnected || target !== current || target.disabled || target.getAttribute('aria-disabled') === 'true') { refuse(); return; }
    if (typeof label === 'string' && label !== expectedLabel) { refuse(); return; }
    target.click();
  });
  sync();

  return () => {
    stopped = true; ++generation;
    clearTimeout(timer); clearInterval(confirm); observer.disconnect(); accentObserver.disconnect();
    Promise.resolve(tap).then(h => h?.remove()).catch(() => {});
    root.classList.remove('native-chrome');
    MovoNative.setChrome(NO_CHROME).catch(() => {});
  };
}
