import { Capacitor } from '@capacitor/core';
import { CONFIRM_MS, ICON_TIMEOUT_MS, ORB_PX, SYNC_DEADLINE_MS, iconMarkup, readChrome, startNativeChrome } from './nativeChrome';
import { TAB_ICON_PX, TAB_PLUS_MARK } from './nativeIcon';
import { MovoNative } from './native';

jest.mock('./native', () => ({ MovoNative: { setChrome: jest.fn(), addListener: jest.fn() } }));

const page = (html) => { document.body.innerHTML = html; return document; };

test('a root screen gives a title, its header buttons and the dock tabs', () => {
  const doc = page(`<main class="screen"><header class="screen-header root"><div class="title-block"><h1>Wallet</h1></div>
    <div class="header-actions"><button class="round-button" aria-label="Search"><svg></svg></button><button class="round-button" aria-label="Notifications"><svg></svg><i class="red-dot"></i></button></div></header></main>
    <nav class="bottom-nav"><button class="nav-item" aria-label="Home"><svg></svg><i class="nav-badge"></i></button><button class="nav-item nav-active" aria-label="Wallet"><svg></svg></button><button class="nav-item nav-center" aria-label="Quick add"><svg></svg></button></nav>`);
  const s = readChrome(doc);
  expect(s.top).toMatchObject({ hidden: false, title: 'Wallet', back: false });
  expect(s.top.actions.map(a => [a.label, a.dot])).toEqual([['Search', false], ['Notifications', true]]);
  expect(s.dock.active).toBe(1);
  expect(s.dock.tabs.map(t => [t.label, t.badge, t.original])).toEqual([['Home', true, false], ['Wallet', false, false], ['Quick add', false, true]]);
  expect(s.dock.tabs.map(t => t.quickAdd)).toEqual([false, false, true]);
});

test('a wide window mirrors every sidebar action with reading direction and account/setup gates intact', () => {
  const doc = page(`<div class="movo-app" dir="rtl"><main class="screen"><header class="screen-header"><h1>Wallet</h1></header></main>
    <nav class="side-nav"><button class="side-item active" data-nav-target="Wallet" aria-label="Wallet"><svg></svg></button>
    <button class="side-item" data-nav-target="NasrinAI" aria-label="NasrinAI"><svg></svg></button>
    <button class="side-item side-add" title="Add transaction" disabled><svg></svg></button>
    <button class="side-item" title="Settings"><svg></svg></button></nav></div>`);
  const state = readChrome(doc);
  expect(state.dock).toMatchObject({ hidden: false, placement: 'leading', direction: 'rtl', active: 0 });
  expect(state.dock.tabs.map(tab => tab.label)).toEqual(['Wallet', 'NasrinAI', 'Add transaction', 'Settings']);
  expect(state.dock.tabs[1].original).toBe(true);
  expect(state.dock.tabs[1].quickAdd).toBe(false);
  expect(state.dock.tabs[2].disabled).toBe(true);
  expect(state.buttons.tabs).toHaveLength(4);
  doc.querySelector('nav').classList.add('is-locked');
  expect(readChrome(doc).dock.hidden).toBe(true);
  doc.body.insertAdjacentHTML('beforeend', '<section role="dialog" aria-modal="true"></section>');
  expect(readChrome(doc).dock.hidden).toBe(true);
});

test('a sub screen has a back button; Home keeps its greeting and sends only its action buttons', () => {
  let s = readChrome(page(`<main class="screen"><header class="screen-header sub"><button class="back-button" aria-label="Back"><svg></svg></button><h1>Help Center</h1><div class="header-actions"></div></header></main>`));
  expect(s.top).toMatchObject({ title: 'Help Center', back: true, actions: [] });
  s = readChrome(page(`<main class="screen"><header class="screen-header home-header"><div class="hello"><h1>Nasrin</h1></div>
    <div class="header-actions"><div class="header-action-buttons"><button class="round-button" aria-label="Search"><svg></svg></button></div><button class="period-pill">Nov</button></div></header></main>`));
  expect(s.top.title).toBe('');
  expect(s.top.actions.map(a => a.label)).toEqual(['Search']);
});

test('native buttons stay behind the launch screen through the last frame of its fade', () => {
  const doc = page('<div id="movo-splash" class="leaving"></div><main class="screen"><header class="screen-header"></header></main><nav class="bottom-nav"><button class="nav-item">Home</button></nav>');
  expect(readChrome(doc)).toMatchObject({ overlay:true, top:{hidden:true}, dock:{hidden:true} });
  doc.getElementById('movo-splash').remove();
  expect(readChrome(doc)).toMatchObject({ overlay:false, top:{hidden:false}, dock:{hidden:false} });
});

test('both bars step aside while a sheet or dialog is open', () => {
  const s = readChrome(page(`<main class="screen"><header class="screen-header root"><h1>Home</h1></header></main><nav class="bottom-nav"><button class="nav-item"></button></nav><section class="sheet" aria-modal="true"></section>`));
  expect(s.overlay).toBe(true);
  expect(s.top.hidden).toBe(true);
  expect(s.dock.hidden).toBe(true);
});

test('Android does not activate iOS native chrome or hide the web navigation', () => {
  const nativePlatform = jest.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(true);
  const platform = jest.spyOn(Capacitor, 'getPlatform').mockReturnValue('android');
  try {
    page('<main class="screen"><header class="screen-header"><h1>MOVO</h1></header></main><nav class="bottom-nav"><button class="nav-item">Home</button></nav>');
    const stop = startNativeChrome();
    expect(document.documentElement.classList.contains('native-chrome')).toBe(false);
    expect(document.querySelector('main.screen .screen-header')).not.toBeNull();
    expect(document.querySelector('nav.bottom-nav')).not.toBeNull();
    stop();
  } finally {
    platform.mockRestore();
    nativePlatform.mockRestore();
  }
});

test('the native dock stays hidden while setup is unfinished (locked web nav)', () => {
  const doc = page(`<main class="screen"><header class="screen-header root"><h1>Sign in</h1></header></main>
    <nav class="bottom-nav is-locked"><button class="nav-item nav-active" aria-label="Home" disabled><svg></svg></button><button class="nav-item" aria-label="Wallet" disabled><svg></svg></button></nav>`);
  expect(readChrome(doc).dock.hidden).toBe(true);
});

test('no header action is marked primary: the native top bar draws the Plus unfilled like the other icons', () => {
  const doc = page(`<main class="screen"><header class="screen-header root"><div class="title-block"><h1>Wallet</h1></div>
    <div class="header-actions"><div class="header-utility-group"><button class="round-button" aria-label="Edit"><svg></svg></button><button class="round-button" aria-label="Notifications"><svg></svg></button></div>
    <button class="round-button accent header-add-action" aria-label="New account"><svg></svg></button></div></header></main>`);
  expect(readChrome(doc).top.actions.map(a => [a.label, a.primary])).toEqual([['Edit', false], ['Notifications', false], ['New account', false]]);
});


test('native chrome mirrors system appearance and disabled states rather than assuming interactive buttons', () => {
  const s = readChrome(page(`<div class="movo-app" data-appearance="system"><main class="screen"><header class="screen-header"><button class="back-button" disabled>Back</button><h1>Wallet</h1><div class="header-actions"><button class="round-button" aria-label="Save" aria-disabled="true"></button></div></header></main><nav class="bottom-nav"><button class="nav-item" disabled>Home</button></nav></div>`));
  expect(s.appearance).toBe('system');
  expect(s.top.backDisabled).toBe(true);
  expect(s.top.actions[0].disabled).toBe(true);
  expect(s.dock.tabs[0].disabled).toBe(true);
});

describe('native bridge startup and fallback', () => {
  let platform, native, canvas, stop, tap;
  const paintedIcon = () => ({ data: new Uint8ClampedArray([0, 0, 0, 255]) });
  const flush = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); };
  beforeEach(() => {
    platform = jest.spyOn(Capacitor, 'getPlatform').mockReturnValue('ios');
    native = jest.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(true);
    canvas = jest.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    document.documentElement.classList.add('ios-system-appearance');
    MovoNative.setChrome.mockResolvedValue({});
    MovoNative.addListener.mockImplementation((name, fn) => { tap = fn; return Promise.resolve({ remove: jest.fn() }); });
    page('<div class="movo-app theme-dark" data-appearance="system"><main class="screen"><header class="screen-header"><h1>Wallet</h1><div class="header-actions"><button class="round-button" aria-label="Save"></button></div></header></main><nav class="bottom-nav"><button class="nav-item" aria-label="Home"></button></nav></div>');
  });
  afterEach(() => { stop?.(); stop = null; document.documentElement.classList.remove('ios-system-appearance'); platform.mockRestore(); native.mockRestore(); canvas.mockRestore(); jest.clearAllMocks(); });

  test.each([false, true])('header icons stay plain with glass enabled and Reduce Transparency %s', async reduced => {
    document.querySelector('.movo-app').classList.add('glass-on');
    document.documentElement.classList.toggle('ios-reduce-transparency', reduced);
    stop = startNativeChrome(); await flush();
    try {
      const { top } = MovoNative.setChrome.mock.calls.at(-1)[0];
      expect(top.glass).toBeFalsy();
      expect(top.actions).toMatchObject([{ primary: false, label: 'Save' }]);
      expect(top.fill).toBeUndefined();
    } finally {
      document.documentElement.classList.remove('ios-reduce-transparency');
    }
  });

  test('Back and all actions use the live readable accent, independent of the dock colour', async () => {
    jest.useFakeTimers();
    try {
      const app = document.querySelector('.movo-app');
      app.style.cssText = '--accent-ink:#a8c5f2; --nav-tier:#d1a55e; --bg: #f3f3f7';
      app.querySelector('header').insertAdjacentHTML('afterbegin', '<button class="back-button">Back</button>');
      stop = startNativeChrome(); await flush();
      expect(MovoNative.setChrome.mock.calls.at(-1)[0]).toMatchObject({
        accent: '#d1a55e', top: { back: true, ink: '#a8c5f2', page: '#f3f3f7' },
      });
      app.style.setProperty('--accent-ink', '#f5cee1');
      app.style.setProperty('--bg', '#0f0f0f');
      await flush(); jest.advanceTimersByTime(60); await flush();
      expect(MovoNative.setChrome.mock.calls.at(-1)[0].top).toMatchObject({ ink: '#f5cee1', page: '#0f0f0f' });
    } finally {
      stop?.(); stop = null; jest.useRealTimers();
    }
  });

  test('web navigation stays available until native bars actually succeed, and System remains unspecified', async () => {
    let resolve;
    MovoNative.setChrome.mockReturnValueOnce(new Promise(done => { resolve = done; }));
    stop = startNativeChrome(); await flush();
    expect(document.documentElement.classList.contains('native-chrome')).toBe(false);
    expect(MovoNative.setChrome.mock.calls[0][0].theme).toBe('system');
    resolve({}); await flush();
    expect(document.documentElement.classList.contains('native-chrome')).toBe(true);
  });

  test('a rejected or late native activation cannot leave the web controls hidden', async () => {
    MovoNative.setChrome.mockRejectedValueOnce(new Error('bridge not ready'));
    stop = startNativeChrome(); await flush();
    expect(document.documentElement.classList.contains('native-chrome')).toBe(false);
    let resolve;
    stop();
    MovoNative.setChrome.mockReturnValueOnce(new Promise(done => { resolve = done; }));
    stop = startNativeChrome(); await flush();
    stop(); stop = null;
    resolve({}); await flush();
    expect(document.documentElement.classList.contains('native-chrome')).toBe(false);
  });

  test('recovers from an early bridge failure even when the visible page stays still', async () => {
    jest.useFakeTimers();
    try {
      MovoNative.setChrome.mockRejectedValueOnce(new Error('bridge not ready'));
      stop = startNativeChrome(); await flush();
      expect(document.documentElement.classList.contains('native-chrome')).toBe(false);
      jest.advanceTimersByTime(CONFIRM_MS + 60); await flush();
      expect(document.documentElement.classList.contains('native-chrome')).toBe(true);
      expect(MovoNative.setChrome.mock.calls.at(-1)[0].dock.hidden).toBe(false);
    } finally {
      stop?.(); stop = null;
      jest.useRealTimers();
    }
  });

  test('a system light/dark change refreshes UIKit semantic colors even when the mirrored buttons do not change', async () => {
    stop = startNativeChrome(); await flush();
    document.querySelector('.movo-app').classList.replace('theme-dark', 'theme-light');
    await new Promise(resolve => setTimeout(resolve, 80)); await flush();
    expect(MovoNative.setChrome.mock.calls.length).toBeGreaterThanOrEqual(2);
    expect(MovoNative.setChrome.mock.calls.at(-1)[0].theme).toBe('system');
  });

  test('continuous descendant mutations cannot starve a new screen header', async () => {
    jest.useFakeTimers();
    try {
      stop = startNativeChrome(); await flush();
      expect(MovoNative.setChrome.mock.calls.at(-1)[0].top.title).toBe('Wallet');
      const main = document.querySelector('main.screen');
      main.innerHTML = '<header class="screen-header sub"><button class="back-button" aria-label="Back"></button><h1>Appearance</h1></header><div class="animated"></div>';
      for (let i = 0; i < 20; i++) {
        main.querySelector('.animated').classList.toggle('tick');
        await flush();
        jest.advanceTimersByTime(10);
        await flush();
      }
      expect(MovoNative.setChrome.mock.calls.at(-1)[0].top).toMatchObject({ title: 'Appearance', back: true });
      expect(document.documentElement.classList.contains('native-chrome')).toBe(true);
    } finally {
      stop?.(); stop = null;
      jest.useRealTimers();
    }
  });

  test('a new screen is mirrored once more even when its update looks unchanged, so a lost update cannot strand the bar', async () => {
    jest.useFakeTimers();
    try {
      stop = startNativeChrome(); await flush();
      jest.advanceTimersByTime(CONFIRM_MS * 2); await flush();
      const settled = MovoNative.setChrome.mock.calls.length;
      expect(settled).toBe(1); // the same screen is not resent
      const old = document.querySelector('main.screen');
      // The next screen, whose payload the bridge lost: the mirror believes it already sent it.
      const next = old.cloneNode(true); old.replaceWith(next);
      jest.advanceTimersByTime(60); await flush();
      expect(MovoNative.setChrome.mock.calls.length).toBe(settled); // identical payload: deduplicated
      jest.advanceTimersByTime(CONFIRM_MS); await flush();
      jest.advanceTimersByTime(60); await flush();
      expect(MovoNative.setChrome.mock.calls.length).toBe(settled + 1);
      expect(MovoNative.setChrome.mock.calls.at(-1)[0].top.title).toBe('Wallet');
      jest.advanceTimersByTime(CONFIRM_MS * 3); await flush();
      expect(MovoNative.setChrome.mock.calls.length).toBe(settled + 1); // once per screen, not a poll of the bridge
    } finally {
      stop?.(); stop = null;
      jest.useRealTimers();
    }
  });

  test('an icon image that never loads cannot keep the native Back control off screen', async () => {
    // jsdom never fires load or error for these data-URL images, like a stalled WKWebView decode.
    jest.useFakeTimers();
    try {
      document.querySelector('main.screen').innerHTML = '<header class="screen-header sub"><button class="back-button" aria-label="Back"><svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg></button><h1>Appearance</h1><div class="header-actions"><button class="round-button" aria-label="Search"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6"/></svg></button></div></header>';
      stop = startNativeChrome(); await flush();
      expect(MovoNative.setChrome).not.toHaveBeenCalled();
      jest.advanceTimersByTime(ICON_TIMEOUT_MS); await flush();
      const top = MovoNative.setChrome.mock.calls.at(-1)[0].top;
      expect(top).toMatchObject({ title: 'Appearance', back: true, backLabel: 'Back', backIcon: undefined });
      expect(top.actions).toEqual([expect.objectContaining({ label: 'Search', icon: undefined })]);
      expect(document.documentElement.classList.contains('native-chrome')).toBe(true);
      // The stalled artwork is not cached as final: the next screen still reaches the native bar within the deadline.
      document.querySelector('main.screen h1').textContent = 'Settings'; await flush();
      jest.advanceTimersByTime(60); await flush();
      jest.advanceTimersByTime(ICON_TIMEOUT_MS); await flush();
      expect(MovoNative.setChrome.mock.calls.at(-1)[0].top).toMatchObject({ title: 'Settings', back: true });
    } finally {
      stop?.(); stop = null;
      for (let i = 0; i < 6; i++) { jest.advanceTimersByTime(2500); await flush(); } // settle cached icon deadlines
      jest.useRealTimers();
    }
  });

  test('an update in flight always reaches the native bar, even while slow artwork keeps changing', async () => {
    // iOS acceptance (#378, 2026-12-04): on a slow simulator the bar kept showing Menu on Appearance. Each update
    // was replaced by a newer one before its icons finished drawing, so none was ever sent.
    jest.useFakeTimers();
    const RealImage = global.Image;
    global.Image = class { set src(_) { setTimeout(() => this.onload?.(), 100); } };
    canvas.mockReturnValue({ drawImage: jest.fn(), getImageData: paintedIcon });
    const png = jest.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue('data:image/png;base64,QUJD');
    try {
      stop = startNativeChrome(); await flush();
      jest.advanceTimersByTime(200); await flush();
      const main = document.querySelector('main.screen');
      main.innerHTML = '<header class="screen-header sub"><button class="back-button" aria-label="Back"><svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg></button><h1>Appearance</h1></header>';
      const tab = document.querySelector('nav.bottom-nav .nav-item');
      for (let i = 0; i < 60; i++) {
        // a live icon whose drawing changes faster than it can be rendered
        tab.innerHTML = `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="${4 + i / 100}"/></svg>`;
        await flush(); jest.advanceTimersByTime(40); await flush();
      }
      expect(MovoNative.setChrome.mock.calls.at(-1)[0].top).toMatchObject({ title: 'Appearance', back: true });
    } finally {
      stop?.(); stop = null;
      for (let i = 0; i < 6; i++) { jest.advanceTimersByTime(2500); await flush(); }
      global.Image = RealImage; png.mockRestore();
      jest.useRealTimers();
    }
  });

  test('a native update that never answers holds the next one only until the deadline', async () => {
    jest.useFakeTimers();
    try {
      MovoNative.setChrome.mockReturnValueOnce(new Promise(() => {}));
      stop = startNativeChrome(); await flush();
      expect(MovoNative.setChrome).toHaveBeenCalledTimes(1);
      document.querySelector('main.screen h1').textContent = 'Appearance'; await flush();
      jest.advanceTimersByTime(60); await flush();
      expect(MovoNative.setChrome).toHaveBeenCalledTimes(1);
      jest.advanceTimersByTime(SYNC_DEADLINE_MS); await flush();
      jest.advanceTimersByTime(60); await flush();
      expect(MovoNative.setChrome.mock.calls.at(-1)[0].top.title).toBe('Appearance');
      expect(document.documentElement.classList.contains('native-chrome')).toBe(true);
    } finally {
      stop?.(); stop = null;
      jest.useRealTimers();
    }
  });

  test('a stalled update restores web navigation after native navigation was active and ignores late replies', async () => {
    jest.useFakeTimers();
    try {
      stop = startNativeChrome(); await flush();
      expect(document.documentElement.classList.contains('native-chrome')).toBe(true);
      let acknowledge;
      MovoNative.setChrome.mockImplementation(payload => payload.top.hidden ? Promise.resolve({}) : new Promise(resolve => { acknowledge ??= resolve; }));
      document.querySelector('main.screen').innerHTML = '<header class="screen-header sub"><button class="back-button">Back</button><h1>Appearance</h1></header>';
      await flush(); jest.advanceTimersByTime(60); await flush();
      expect(MovoNative.setChrome.mock.calls.at(-1)[0].top.title).toBe('Appearance');
      jest.advanceTimersByTime(SYNC_DEADLINE_MS); await flush();
      expect(document.documentElement.classList.contains('native-chrome')).toBe(false);
      expect(MovoNative.setChrome).toHaveBeenCalledWith({ top: { hidden: true, edge: 'none' }, dock: { hidden: true } });
      acknowledge({}); await flush();
      expect(document.documentElement.classList.contains('native-chrome')).toBe(false);
    } finally {
      stop?.(); stop = null;
      jest.useRealTimers();
    }
  });

  test('the tabs still open while iOS has not answered an update for longer than the deadline', async () => {
    jest.useFakeTimers();
    try {
      stop = startNativeChrome(); await flush();
      MovoNative.setChrome.mockImplementation(() => new Promise(() => {})); // nothing reaches UIKit: the old bars stay up
      document.querySelector('main.screen').innerHTML = '<header class="screen-header"><h1>Menu</h1><div class="header-actions"><button class="round-button" aria-label="Settings"></button></div></header>';
      await flush(); jest.advanceTimersByTime(60); await flush();
      jest.advanceTimersByTime(SYNC_DEADLINE_MS); await flush();
      expect(document.documentElement.classList.contains('native-chrome')).toBe(false);
      const opened = jest.fn(); document.querySelector('.nav-item').onclick = opened;
      const acted = jest.fn(); document.querySelector('.round-button').onclick = acted;
      tap({ kind: 'tab', index: 0, label: 'A tab that is no longer there' });
      tap({ kind: 'tab', index: 0 });
      tap({ kind: 'action', index: 0, label: 'Settings' });
      expect(opened).not.toHaveBeenCalled();
      expect(acted).not.toHaveBeenCalled();
      tap({ kind: 'tab', index: 0, label: document.querySelector('.nav-item').getAttribute('aria-label') });
      expect(opened).toHaveBeenCalledTimes(1);
      const again = () => tap({ kind: 'tab', index: 0, label: document.querySelector('.nav-item').getAttribute('aria-label') });
      // UIKit's bar can still be drawn over a sheet, the lock screen or the setup gate. Nothing may open behind them.
      const sheet = document.body.appendChild(document.createElement('section'));
      for (const [name, modal] of [['sheet', 'true'], ['lock-screen', 'true'], ['log-prompt', null]]) {
        sheet.className = name;
        if (modal) sheet.setAttribute('aria-modal', modal); else sheet.removeAttribute('aria-modal');
        again();
      }
      sheet.remove();
      document.querySelector('nav.bottom-nav').classList.add('is-locked'); again();
      document.querySelector('nav.bottom-nav').classList.remove('is-locked');
      document.querySelector('.nav-item').disabled = true; again();
      expect(opened).toHaveBeenCalledTimes(1);
    } finally { stop?.(); stop = null; jest.useRealTimers(); }
  });

  test('first launch does not render the icon-only dock behind the guide', async () => {
    document.body.insertAdjacentHTML('beforeend', '<section class="movo-film" aria-modal="true"></section>');
    document.querySelector('.nav-item').innerHTML = '<svg><path d="M1 1h3v2z"/></svg>';
    stop = startNativeChrome(); await flush();
    expect(MovoNative.setChrome.mock.calls.at(-1)[0].dock.hidden).toBe(true);
  });

  test.each(['decode', 'transparent', 'encode'])('a failed dock icon (%s) keeps web navigation visible and retries the same artwork', async failure => {
    jest.useFakeTimers();
    const RealImage = global.Image;
    let made = 0;
    global.Image = class {
      set src(_) {
        made += 1;
        const fail = made === 1 && failure === 'decode';
        Promise.resolve().then(() => fail ? this.onerror() : this.onload());
      }
    };
    const pixels = jest.fn(paintedIcon);
    if (failure === 'transparent') pixels.mockReturnValueOnce({ data: new Uint8ClampedArray([255, 255, 255, 0]) });
    canvas.mockReturnValue({ drawImage: jest.fn(), getImageData: pixels });
    const png = jest.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue('data:image/png;base64,QUJD');
    if (failure === 'encode') png.mockReturnValueOnce('data:,');
    try {
      document.querySelector('.nav-item').innerHTML = `<svg data-case="${failure}"><path d="M2 2h14v14z"/></svg>`;
      stop = startNativeChrome(); await flush();
      expect(document.documentElement.classList.contains('native-chrome')).toBe(false);
      expect(MovoNative.setChrome.mock.calls.at(-1)[0].dock.hidden).toBe(true);
      jest.advanceTimersByTime(CONFIRM_MS + 60); await flush();
      expect(document.documentElement.classList.contains('native-chrome')).toBe(true);
      expect(MovoNative.setChrome.mock.calls.at(-1)[0].dock).toMatchObject({ hidden: false, tabs: [{ icon: 'QUJD' }] });
      document.querySelector('main.screen h1').textContent = 'Settings'; await flush();
      jest.advanceTimersByTime(60); await flush();
      expect(made).toBe(2); // reuse the successful PNG
    } finally {
      stop?.(); stop = null;
      global.Image = RealImage; png.mockRestore();
      jest.useRealTimers();
    }
  });

  test('artwork that missed the deadline is drawn on a later retry without another page change', async () => {
    jest.useFakeTimers();
    const RealImage = global.Image;
    let made = 0;
    // The first decode stalls; later ones load normally.
    global.Image = class { set src(_) { made += 1; if (made > 1) Promise.resolve().then(() => this.onload?.()); } };
    canvas.mockReturnValue({ drawImage: jest.fn(), getImageData: paintedIcon });
    const png = jest.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue('data:image/png;base64,QUJD');
    try {
      document.querySelector('main.screen').innerHTML = '<header class="screen-header sub"><button class="back-button" aria-label="Back"><svg viewBox="0 0 24 24"><path d="M14 6l-6 6 6 6"/></svg></button><h1>Appearance</h1></header>';
      stop = startNativeChrome(); await flush();
      jest.advanceTimersByTime(ICON_TIMEOUT_MS); await flush();
      expect(MovoNative.setChrome.mock.calls.at(-1)[0].top).toMatchObject({ back: true, backIcon: undefined });
      jest.advanceTimersByTime(1000); await flush();
      expect(MovoNative.setChrome.mock.calls.at(-1)[0].top).toMatchObject({ back: true, backIcon: 'QUJD' });
      const calls = MovoNative.setChrome.mock.calls.length;
      jest.advanceTimersByTime(10000); await flush();
      expect(MovoNative.setChrome.mock.calls).toHaveLength(calls); // nothing left to retry
    } finally {
      stop?.(); stop = null;
      for (let i = 0; i < 6; i++) { jest.advanceTimersByTime(2500); await flush(); } // settle cached icon deadlines
      global.Image = RealImage; png.mockRestore();
      jest.useRealTimers();
    }
  });

  test('identical native payloads refresh replaced web control references', async () => {
    jest.useFakeTimers();
    try {
      stop = startNativeChrome(); await flush();
      const previous = document.querySelector('.round-button');
      const replacement = previous.cloneNode(true);
      const click = jest.fn(); replacement.onclick = click;
      previous.replaceWith(replacement);
      await flush();
      jest.advanceTimersByTime(60); await flush();
      expect(MovoNative.setChrome).toHaveBeenCalledTimes(1);
      tap({ kind: 'action', index: 0 });
      expect(click).toHaveBeenCalledTimes(1);
    } finally {
      stop?.(); stop = null;
      jest.useRealTimers();
    }
  });

  test('native Back works before acknowledgement and ignores taps from a previous screen', async () => {
    jest.useFakeTimers();
    try {
      stop = startNativeChrome(); await flush();
      MovoNative.setChrome.mockReturnValueOnce(new Promise(() => {}));
      const appearance = document.createElement('main');
      appearance.className = 'screen';
      appearance.innerHTML = '<header class="screen-header"><button class="back-button" aria-label="Back"></button><h1>Appearance</h1></header>';
      document.querySelector('main.screen').replaceWith(appearance);
      const back = jest.fn();
      appearance.querySelector('button').onclick = back;
      await flush(); jest.advanceTimersByTime(60); await flush();
      const { backTarget } = MovoNative.setChrome.mock.calls.at(-1)[0].top;
      expect(backTarget).toEqual(expect.any(String));
      tap({ kind: 'back', label: 'Back', backTarget });
      expect(back).toHaveBeenCalledTimes(1);

      const settings = appearance.cloneNode(true);
      settings.querySelector('h1').textContent = 'Settings';
      const stale = jest.fn();
      settings.querySelector('button').onclick = stale;
      appearance.replaceWith(settings);
      tap({ kind: 'back', label: 'Back', backTarget });
      expect(stale).not.toHaveBeenCalled();
    } finally {
      stop?.(); stop = null;
      jest.useRealTimers();
    }
  });

  test('a delayed labeled native tap never clicks a different action or a replaced rail control', async () => {
    jest.useFakeTimers();
    try {
      stop = startNativeChrome(); await flush();
      const action = document.querySelector('.round-button');
      const click = jest.fn(); action.onclick = click;
      tap({ kind: 'action', index: 0, label: 'Settings' });
      expect(click).not.toHaveBeenCalled();
      tap({ kind: 'action', index: 0, label: 'Save' });
      expect(click).toHaveBeenCalledTimes(1);
      const old = document.querySelector('.nav-item');
      const rail = document.createElement('nav'); rail.className = 'side-nav';
      rail.innerHTML = '<button aria-label="Settings">Settings</button>';
      old.parentElement.after(rail);
      const railClick = jest.fn(); rail.firstElementChild.onclick = railClick;
      tap({ kind: 'tab', index: 0, label: 'Home' });
      expect(railClick).not.toHaveBeenCalled();
      await flush(); jest.advanceTimersByTime(60); await flush();
      tap({ kind: 'tab', index: 0, label: 'Settings' });
      expect(railClick).toHaveBeenCalledTimes(1);
    } finally {
      stop?.(); stop = null; jest.useRealTimers();
    }
  });

  test('a refused tab tap sends the unchanged page again so UIKit drops the wrong highlight', async () => {
    jest.useFakeTimers();
    try {
      stop = startNativeChrome(); await flush();
      const sent = MovoNative.setChrome.mock.calls.length;
      tap({ kind: 'tab', index: 0, label: 'A tab that is no longer there' });
      await flush(); jest.advanceTimersByTime(60); await flush();
      expect(MovoNative.setChrome.mock.calls.length).toBe(sent + 1);
    } finally { stop?.(); stop = null; jest.useRealTimers(); }
  });

  test('stale native taps cannot activate disabled or modal-covered web actions', async () => {
    stop = startNativeChrome(); await flush();
    const button = document.querySelector('.round-button'); const click = jest.fn(); button.onclick = click;
    tap({ kind: 'action', index: 0 }); expect(click).toHaveBeenCalledTimes(1);
    button.setAttribute('aria-disabled', 'true');
    tap({ kind: 'action', index: 0 }); expect(click).toHaveBeenCalledTimes(1);
    button.removeAttribute('aria-disabled');
    const overlay = document.createElement('section'); overlay.setAttribute('aria-modal', 'true'); document.body.append(overlay);
    tap({ kind: 'action', index: 0 }); expect(click).toHaveBeenCalledTimes(1);
  });
});

test.each(['ltr', 'rtl'])('the Duo rail stays on the physical right in %s and hides with the dialog', direction => {
  const doc = page(`<div class="movo-app layout-right-rail" dir="${direction}"><nav class="side-nav">
    <button data-nav-target="Home" aria-label="Home"></button>
    <button class="active" data-nav-target="Wallet" aria-label="Wallet"></button>
  </nav></div>`);
  expect(readChrome(doc).dock).toMatchObject({ placement: 'right', hidden: false, active: 1, direction });
  doc.body.insertAdjacentHTML('beforeend', '<section aria-modal="true" role="dialog"></section>');
  expect(readChrome(doc).dock.hidden).toBe(true);
});

test.each(['ltr', 'rtl'])('a Duo bar on the left stays left in %s, and a detail column keeps the bars', direction => {
  const doc = page(`<div class="movo-app layout-right-rail rail-left has-columns" dir="${direction}">
    <main class="screen"><header class="screen-header root"><h1>Transactions</h1></header></main>
    <nav class="side-nav"><button class="active" data-nav-target="Transactions" aria-label="Transactions"></button></nav>
    <div class="detail-column"><section class="sheet tx-detail-sheet" role="region"></section></div></div>`);
  expect(readChrome(doc)).toMatchObject({ overlay: false, top: { hidden: false, half: direction === 'rtl' ? 'right' : 'left' }, dock: { placement: 'left', hidden: false } });
  doc.querySelector('.movo-app').classList.add('list-first');
  expect(readChrome(doc).top.half).toBe(direction === 'rtl' ? 'left' : 'right');
  doc.querySelector('.movo-app').classList.remove('has-columns');
  expect(readChrome(doc).top.half).toBeUndefined();
});

test('an ordinary sheet lets the bars fade, steps them back as it closes, and full dialogs still hide them at once', () => {
  const base = `<main class="screen"><header class="screen-header root"><h1>Transactions</h1></header></main><nav class="bottom-nav"><button class="nav-item"></button></nav>`;
  let s = readChrome(page(`${base}<section class="sheet sheet-center tx-detail-sheet" aria-modal="true"></section>`));
  expect(s).toMatchObject({ overlay: true, transition: 'fade', top: { hidden: true }, dock: { hidden: true } });
  s = readChrome(page(`${base}<section class="sheet sheet-center tx-detail-sheet closing" aria-modal="true"></section>`));
  expect(s).toMatchObject({ overlay: false, transition: 'fade', top: { hidden: false }, dock: { hidden: false } });
  s = readChrome(page(`${base}<section class="sheet closing" aria-modal="true"></section><section class="sheet" aria-modal="true"></section>`));
  expect(s).toMatchObject({ overlay: true, dock: { hidden: true } });
  s = readChrome(page(`${base}<div class="auth-dialog" role="dialog" aria-modal="true"></div>`));
  expect(s).toMatchObject({ overlay: true, transition: 'instant', dock: { hidden: true } });
  s = readChrome(page(`<div id="movo-splash"></div>${base}<section class="sheet" aria-modal="true"></section>`));
  expect(s).toMatchObject({ overlay: true, transition: 'instant' });
});

test('a pending payment alert blocks native taps while the user reviews the amount', () => {
  const doc = page('<nav class="side-nav"><button>Home</button></nav><div class="log-prompt" role="alertdialog"></div>');
  expect(readChrome(doc).dock.hidden).toBe(true);
});

test('a partial fold releases full-window chrome so the header stays inside its own safe pane', () => {
  const doc = page('<div class="movo-app layout-pane"><main class="screen"><header class="screen-header"><h1>Wallet</h1></header></main><nav class="fold-nav"><button>Home</button></nav></div>');
  const state = readChrome(doc);
  expect(state.top.hidden).toBe(true);
  expect(state.dock.hidden).toBe(true);
});

describe('native dock icons', () => {
  const mark = () => {
    const holder = document.createElement('div');
    holder.innerHTML = '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="12" r="1" opacity="0.5"/></svg>';
    return holder.firstChild;
  };

  test('the NasrinAI tab is drawn like the web dock: the mark in a filled accent orb', () => {
    const markup = iconMarkup(mark(), { original: true, orb: { fill: '#2e7d32', ink: '#ffffff' } });
    expect(markup).toContain(`width="${ORB_PX}" height="${ORB_PX}" viewBox="0 0 40 40"`);
    expect(markup).toContain('<circle cx="20" cy="20" r="20" fill="#2e7d32"/>');
    expect(markup).toContain('x="6.5" y="6.5" width="27" height="27" viewBox="0 0 24 24" color="#ffffff" fill="#ffffff"');
    expect(markup).toContain('opacity="0.5"');
    expect(markup).not.toContain('currentColor');
  });

  test('the centre Plus can be drawn without a fill: the glyph alone in the accent', () => {
    const markup = iconMarkup(mark(), { original: true, orb: { fill: '', ink: '#e46aa6' } });
    expect(markup).toContain(`width="${ORB_PX}" height="${ORB_PX}" viewBox="0 0 40 40"`);
    expect(markup).not.toContain('<circle cx="20"');
    expect(markup).toContain('color="#e46aa6" fill="#e46aa6"');
    expect(markup).not.toContain('currentColor');
  });

  test('the phone Quick Add Plus keeps its 3x accent glyph without a filled circle', () => {
    const holder = document.createElement('div');
    holder.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M12 5v14M5 12h14"/></svg>';
    const markup = iconMarkup(holder.firstChild, { original: true, orb: { ink: '#2e7d32' } });
    expect(markup).toContain('width="120" height="120" viewBox="0 0 40 40"');
    expect(markup).toContain('width="27" height="27"');
    expect(markup).toContain('stroke="#2e7d32"');
    expect(markup).toContain('M12 5v14M5 12h14');
    expect(markup).not.toContain('<circle');
    expect(markup).not.toContain('currentColor');
  });

  test('other tabs stay black template icons', () => {
    const markup = iconMarkup(mark());
    expect(markup).toContain('width="72" height="72"');
    expect(markup).toContain('fill="#000000"');
    expect(markup).not.toContain('<circle cx="20"');
  });

  test('bottom bar tabs are 28pt and their Plus grows with them', () => {
    const markup = iconMarkup(mark(), { size: TAB_ICON_PX });
    expect(TAB_ICON_PX).toBe(84);
    expect(markup).toContain('width="84" height="84"');
    const plus = iconMarkup(mark(), { original: true, orb: { ink: '#777777', mark: TAB_PLUS_MARK } });
    expect(plus).toContain('x="4" y="4" width="32" height="32"');
    expect(plus).toContain(`width="${ORB_PX}" height="${ORB_PX}"`);
  });
});

test("UIKit colours the bottom bar's Plus like the other icons; the wide rail keeps the web colour", () => {
  const source = require('fs').readFileSync(require('path').join(__dirname, 'nativeChrome.js'), 'utf8');
  expect(source).toContain('original: t.original && !(bottom && t.quickAdd)');
});

describe("UIKit's blur under Home's header", () => {
  const home = (header, wrap = html => html) => readChrome(page(`<main class="screen">${wrap(`<header class="screen-header home-header${header}"><div class="hello"><h1>Nasrin</h1></div></header>`)}</main>`)).top.edge;

  test('stays off under a pinned Home header, waits for scrolling where it is not pinned and is untouched elsewhere', () => {
    const style = document.head.appendChild(document.createElement('style'));
    style.textContent = '.home-header { position: sticky; }'; // as App.css pins it on iPhone (HomeHeaderEdges.test.js)
    expect(home('')).toBe('none');
    style.remove();
    expect(home('')).toBe('scroll');
    expect(home(' home-hero')).toBe('none');
    expect(home('', html => `<div class="home-hero-block">${html}</div>`)).toBe('none');
    expect(readChrome(page('<main class="screen"><header class="screen-header"><h1>Wallet</h1></header></main>')).top.edge).toBeUndefined();
  });

  test('stays off while MOVO is loading, so no pale strip covers the loading screen', () => {
    const wallet = '<main class="screen"><header class="screen-header"><h1>Wallet</h1></header></main>';
    expect(readChrome(page('')).top.edge).toBe('none');
    expect(readChrome(page(`<div id="movo-splash"></div>${wallet}`)).top.edge).toBe('none');
    expect(readChrome(page(`<div class="movo-session-splash"></div>${wallet}`)).top.edge).toBe('none');
    // An ordinary sheet only fades the bar out: the page behind it keeps its edge instead of flashing.
    expect(readChrome(page(`${wallet}<div class="sheet" role="dialog" aria-modal="true"></div>`)).top.edge).toBeUndefined();
    const read = file => require('fs').readFileSync(require('path').join(process.cwd(), 'ios/App/App', file), 'utf8');
    const web = read('MainViewController.swift');
    expect(web).toContain('web.scrollView.topEdgeEffect.isHidden = true'); // before the first page has loaded
    expect(web).toContain('web.scrollView.bottomEdgeEffect.isHidden = true');
    const chrome = read('GlassChrome.swift');
    expect(chrome).toContain('private var headerEdge: String? = "none"');
    expect(chrome).toContain('guard #available(iOS 26.0, *), let pageScroll, !barHidden || !fade else { return }');
  });

  test("a scrolled row cannot be read through the title: the page's colour fills in behind it", () => {
    const swift = require('fs').readFileSync(require('path').join(process.cwd(), 'ios/App/App/GlassChrome.swift'), 'utf8');
    expect(swift).toContain('titleWash.color = (top["page"] as? String)');
    // Nothing at rest, where the scenery shows, and nothing on Home, which has its own header.
    expect(swift).toContain('titleWash.show(headerEdge == nil ? (moved - 4) / 20 : 0)');
    // It ends fully clear, so no line shows below the bar.
    expect(swift).toContain('[0.94, 0.94, 0.7, 0.32, 0.08, 0]');
  });

  test('the native bar reads the setting and follows the page scroll', () => {
    const swift = require('fs').readFileSync(require('path').join(process.cwd(), 'ios/App/App/GlassChrome.swift'), 'utf8');
    expect(swift).toContain('headerEdge = top["edge"] as? String');
    expect(swift).toContain('headerEdge == "none" || (headerEdge == "scroll" && resting)');
    expect(swift).toContain('observe(\\.contentOffset)');
  });
});
