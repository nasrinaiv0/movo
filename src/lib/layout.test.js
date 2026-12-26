import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { Capacitor, registerPlugin } from '@capacitor/core';
import { layoutForText, deviceKind, panesFromNative, preferredPane, useLayout } from './layout';

jest.mock('@capacitor/core', () => ({ ...jest.requireActual('@capacitor/core'),
  registerPlugin: jest.fn(() => ({ addListener: jest.fn(), getWindowLayout: jest.fn() })) }));

global.IS_REACT_ACT_ENVIRONMENT = true;

function probe(queries) {
  window.matchMedia = (q) => ({ matches: queries.some(x => q.includes(x)), addEventListener() {}, removeEventListener() {} });
  let seen; const Probe = () => { seen = useLayout(); return null; };
  const el = document.createElement('div'); const root = createRoot(el);
  act(() => root.render(<Probe />)); act(() => root.unmount());
  return seen;
}

afterEach(() => { delete window.matchMedia; });

test('phone by default, tablet and desktop by width, dual on two-segment screens', () => {
  expect(probe([])).toEqual({ mode: 'phone', dual: false });
  expect(probe(['min-width: 768px'])).toEqual({ mode: 'tablet', dual: false, columns: true });
  const width = window.innerWidth;
  window.innerWidth = 1120;
  expect(probe(['min-width: 768px', 'min-width: 1100px'])).toEqual({ mode: 'desktop', dual: false });
  window.innerWidth = width;
  expect(probe(['horizontal-viewport-segments: 2'])).toEqual({ mode: 'tablet', dual: true });
  expect(probe(['vertical-viewport-segments: 2'])).toEqual({ mode: 'phone', dual: true });
});

test('a continuous open phone pairs sections, while a narrow cover never inherits its width', () => {
  const original = window.innerWidth;
  try {
    window.innerWidth = 674;
    expect(probe([])).toMatchObject({ mode: 'phone', expanded: true });
    window.getWindowSegments = () => [0, 354].map(x => ({ x, y: 0, width: 320, height: 720 }));
    expect(probe([])).toMatchObject({ mode: 'phone', cover: true, posture: 'book' });
    expect(probe([]).expanded).toBeUndefined();
  } finally {
    window.innerWidth = original;
    delete window.getWindowSegments;
  }
});

test('native physical-pixel hinges scale into the current WebView CSS viewport', () => {
  const panes = panesFromNative({ width: 2000, height: 1600, folds: [{ left: 980, right: 1020, top: 0, bottom: 1600, separating: true }] }, 1000, 800);
  expect(panes).toEqual([{ x: 0, y: 0, width: 490, height: 800 }, { x: 510, y: 0, width: 490, height: 800 }]);
  expect(preferredPane(panes, 1000, 800)).toEqual(panes[0]);
  expect(preferredPane(panes, 1000, 800, true)).toEqual(panes[1]);
});

test('tabletop creases and trifold windows yield usable panes without including a hinge', () => {
  expect(panesFromNative({ width: 800, height: 1000, folds: [{ left: 0, right: 800, top: 500, bottom: 500, separating: true }] }, 800, 1000))
    .toEqual([{ x: 0, y: 0, width: 800, height: 500 }, { x: 0, y: 500, width: 800, height: 500 }]);
  const panes = panesFromNative({ width: 1200, height: 800, folds: [400, 800].map(left => ({ left, right: left, top: 0, bottom: 800, separating: true })) }, 1200, 800);
  expect(panes).toHaveLength(3);
  expect(panes.map(p => p.width)).toEqual([400, 400, 400]);
});

test.each([
  null, { width: 0, height: 800, folds: [] },
  { width: 800, height: 600, folds: [{ left: NaN, right: 410, top: 0, bottom: 600, separating: true }] },
  { width: 800, height: 600, folds: [{ left: 390, right: 410, top: 0, bottom: 600, separating: false }] },
  { width: 800, height: 600, folds: [{ left: 390, right: 410, top: 0, bottom: 200, separating: true }] },
  { width: 800, height: 600, folds: [{ left: -10, right: 410, top: 0, bottom: 600, separating: true }] },
])('invalid or non-separating features keep the normal width-based layout (%p)', value => {
  expect(panesFromNative(value, 800, 600)).toEqual([]);
});

test('malformed, overlapping and out-of-window browser panes are rejected', () => {
  expect(preferredPane([{ x: 0, y: 0, width: 500, height: 600 }, { x: 400, y: 0, width: 400, height: 600 }], 800, 600)).toBeNull();
  expect(preferredPane([{ x: 0, y: 0, width: 0, height: 600 }, { x: 400, y: 0, width: 500, height: 600 }], 800, 600)).toBeNull();
});

describe('live resizing and native lifecycle', () => {
  let root, el, seen, native, platform;
  const bridge = registerPlugin.mock.results[0].value;
  const flush = async () => { await act(async () => { await Promise.resolve(); jest.advanceTimersByTime(32); }); };
  beforeEach(() => {
    jest.useFakeTimers();
    window.matchMedia = jest.fn(() => ({ matches: false, addEventListener: jest.fn(), removeEventListener: jest.fn() }));
    native = jest.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(false);
    platform = jest.spyOn(Capacitor, 'getPlatform').mockReturnValue('android');
    bridge.addListener.mockResolvedValue({ remove: jest.fn() });
    bridge.getWindowLayout.mockResolvedValue({ width: 0, height: 0, folds: [] });
    el = document.createElement('div'); document.body.appendChild(el); root = createRoot(el);
    const Probe = () => { seen = useLayout(); return null; };
    root.renderProbe = () => act(() => root.render(<Probe />));
  });
  afterEach(async () => {
    act(() => root.unmount()); await Promise.resolve(); el.remove();
    delete window.getWindowSegments; document.documentElement.dir = '';
    native.mockRestore(); platform.mockRestore(); jest.useRealTimers(); jest.clearAllMocks();
  });

  test('fold, direction change and unfold update the same mounted hook and clean up listeners', async () => {
    root.renderProbe(); await flush();
    expect(seen.mode).toBe('phone');
    const half = (document.documentElement.clientWidth || innerWidth) / 2;
    window.getWindowSegments = () => [{ left: 0, top: 0, width: half, height: innerHeight }, { left: half, top: 0, width: half, height: innerHeight }];
    window.dispatchEvent(new Event('resize')); await flush();
    expect(seen.pane.x).toBe(0);
    expect(seen.posture).toBe('book');
    expect(seen.companion.x).toBe(half);
    document.documentElement.dir = 'rtl'; await flush(); await flush();
    expect(seen.pane.x).toBe(half);
    expect(seen.companion.x).toBe(0);
    window.getWindowSegments = () => [];
    window.dispatchEvent(new Event('orientationchange')); await flush();
    expect(seen.pane).toBeUndefined();
    expect(seen.companion).toBeUndefined();
    expect(bridge.getWindowLayout).not.toHaveBeenCalled();
  });

  test('a tabletop exposes controls below the screen, tiny or multiple folds stay single-pane', async () => {
    window.getWindowSegments = () => [{ x: 0, y: 0, width: 700, height: 350 }, { x: 0, y: 370, width: 700, height: 350 }];
    root.renderProbe(); await flush();
    expect(seen.posture).toBe('tabletop');
    expect(seen.companion.y).toBe(370);
    for (const widths of [[700, 180], [300, 300, 300]]) {
      window.getWindowSegments = () => widths.map((width, i) => ({ x: widths.slice(0, i).reduce((a, b) => a + b, 0), y: 0, width, height: 680 }));
      window.dispatchEvent(new Event('resize')); await flush();
      expect(seen.pane.x).toBe(0);
      expect(seen.companion).toBeUndefined();
    }
  });

  test('new native events beat a stale initial snapshot and no callbacks survive unmount', async () => {
    native.mockReturnValue(true);
    let resolve;
    bridge.getWindowLayout.mockReturnValue(new Promise(done => { resolve = done; }));
    const remove = jest.fn(); bridge.addListener.mockResolvedValue({ remove });
    root.renderProbe(); await flush();
    const receive = bridge.addListener.mock.calls[0][1];
    receive({ width: 1000, height: 1000, folds: [{ left: 500, right: 500, top: 0, bottom: 1000, separating: true }] });
    await flush(); expect(seen.dual).toBe(true);
    resolve({ width: 1000, height: 1000, folds: [] }); await flush();
    expect(seen.dual).toBe(true);
    act(() => root.unmount()); await flush();
    expect(remove).toHaveBeenCalledTimes(1);
    receive({ width: 1000, height: 1000, folds: [] }); await flush();
    expect(seen.dual).toBe(true);
  });

  test('older Android bridges reject without disabling the browser layout', async () => {
    native.mockReturnValue(true);
    bridge.getWindowLayout.mockRejectedValue(new Error('unimplemented'));
    bridge.addListener.mockRejectedValue(new Error('unimplemented'));
    root.renderProbe(); await flush();
    expect(seen).toEqual({ mode: 'phone', dual: false });
  });
});

test('UIKit uses a right rail on the expanded display or a compact vertical-bar pose', () => {
  const html = document.documentElement;
  const original = window.innerWidth;
  const height = window.innerHeight;
  try {
    window.innerWidth = 674;
    expect(probe([]).rightRail).toBeUndefined();
    html.classList.add('ios-right-rail');
    expect(probe([]).rightRail).toBe(true);
    window.innerHeight = 390;
    expect(probe([]).splitChat).toBe(true);
    window.innerWidth = 390;
    expect(probe([]).splitChat).toBeUndefined();
    expect(probe([]).rightRail).toBeUndefined();
    html.classList.add('ios-vertical-bars');
    expect(probe([])).toMatchObject({ rightRail: true, cover: true });
    window.getWindowSegments = () => [0, 200].map(x => ({ x, y: 0, width: 190, height: 390 }));
    expect(probe([]).rightRail).toBeUndefined();
  } finally {
    window.innerWidth = original;
    window.innerHeight = height;
    html.classList.remove('ios-right-rail', 'ios-vertical-bars');
    delete window.getWindowSegments;
  }
});

test('native division reports choose the safe pane, clearing on unfold and keeping keyboard chat reachable', () => {
  const html = document.documentElement;
  html.classList.add('ios-right-rail');
  const original = { w: innerWidth, h: innerHeight, viewport: window.visualViewport };
  try {
    window.innerWidth = 898; window.innerHeight = 674;
    window.visualViewport = Object.assign(new EventTarget(), { height: 350 });
    expect(probe([])).toMatchObject({ rightRail: true, splitChat: true });
    html.dataset.iosWindow = JSON.stringify({ width: 898, height: 674, folds: [
      { left: 447, right: 451, top: 0, bottom: 674, separating: true },
    ] });
    expect(probe([])).toMatchObject({ posture: 'book', pane: { width: 447 }, companion: { x: 451 } });
    delete html.dataset.iosWindow;
    expect(probe([]).pane).toBeUndefined();
    window.innerWidth = 390; window.innerHeight = 760;
    html.classList.add('ios-vertical-bars');
    window.visualViewport.height = 310;
    expect(probe([]).keyboardCompact).toBe(true);
    window.visualViewport.height = 760;
    expect(probe([]).keyboardCompact).toBeUndefined();
  } finally {
    html.classList.remove('ios-vertical-bars');
    delete html.dataset.iosWindow;
    html.classList.remove('ios-right-rail');
    window.innerWidth = original.w; window.innerHeight = original.h; window.visualViewport = original.viewport;
  }
});

test('an iPhone Duo host decides the bar side and when a list fits beside its detail', () => {
  const html = document.documentElement;
  const original = { w: window.innerWidth, h: window.innerHeight };
  const at = (width, height, bars, inset = 0) => {
    window.innerWidth = width; window.innerHeight = height;
    if (bars) html.dataset.iosBars = bars; else delete html.dataset.iosBars;
    html.style.setProperty('--ios-bar-inset', inset + 'px');
    return probe([]);
  };
  try {
    html.classList.add('ios-right-rail');
    // Open, turned sideways: bars at the side the host names, list and detail.
    expect(at(898, 674, 'right', 76)).toMatchObject({ rightRail: true, bars: 'right', columns: true });
    expect(at(898, 674, 'left', 76)).toMatchObject({ rightRail: true, bars: 'left', columns: true });
    // Open, upright: bars along the edges even though the window is wider than 600.
    const upright = at(674, 898, 'bottom');
    expect(upright).toMatchObject({ mode: 'phone', bars: 'bottom', columns: true });
    expect(upright.rightRail).toBeUndefined();
    // Closed: bars at the camera's side, one page.
    const closed = at(469, 674, 'left', 76);
    expect(closed).toMatchObject({ rightRail: true, bars: 'left' });
    expect(closed.columns).toBeUndefined();
    // Only an iPhone Duo sends a placement. Without a wide window's media queries nothing else splits.
    for (const [width, height] of [[1194, 834], [898, 674], [844, 390], [390, 844]]) {
      const other = at(width, height, null);
      expect(other.bars).toBeUndefined();
      expect(other.columns).toBeUndefined();
    }
    expect(at(898, 674, 'middle').bars).toBeUndefined();
  } finally {
    html.classList.remove('ios-right-rail');
    delete html.dataset.iosBars;
    html.style.removeProperty('--ios-bar-inset');
    window.innerWidth = original.w; window.innerHeight = original.h;
  }
});

test.each([
  ['phone', { width: 390, short: 390, ratio: 2.16, touch: true }],
  ['phone on its side', { width: 844, short: 390, ratio: 2.16, touch: true }, 'tablet'],
  ['fold cover', { width: 344, short: 344, ratio: 2.56, touch: true, native: 'android', folds: 0 }, 'phone'],
  ['fold open', { width: 674, short: 674, ratio: 1.25, touch: true }, 'fold'],
  ['fold open, turned', { width: 884, short: 720, ratio: 1.23, touch: true, native: 'android' }, 'fold'],
  ['large fold', { width: 860, short: 830, ratio: 1.04, touch: true }, 'fold'],
  ['fold that reports its hinge', { width: 960, short: 700, ratio: 1.37, native: 'android', folds: 1 }, 'fold'],
  ['trifold opened flat', { width: 1080, short: 792, ratio: 1.36, native: 'android', folds: 2 }, 'tablet'],
  ['split window on a fold', { width: 420, short: 720, ratio: 1.23, native: 'android', folds: 1 }, 'phone'],
  ['iPad upright', { width: 834, short: 834, ratio: 1.43, touch: true, native: 'ios' }, 'tablet'],
  ['iPad on its side', { width: 1194, short: 834, ratio: 1.43, touch: true, native: 'ios' }, 'tablet'],
  ['iPad in Safari', { width: 1366, short: 1024, ratio: 1.33, touch: true }, 'tablet'],
  ['iPad app in a square window', { width: 800, short: 780, ratio: 1.02, touch: true, native: 'ios' }, 'tablet'],
  ['Android app on a laptop', { width: 1440, short: 900, ratio: 1.6, native: 'android' }, 'tablet'],
  ['laptop', { width: 1280, short: 720, ratio: 1.78 }, 'desktop'],
  ['square monitor', { width: 1280, short: 1024, ratio: 1.25 }, 'desktop'],
  ['narrow browser window', { width: 900, short: 1080, ratio: 1.78 }, 'tablet'],
])('%s gets its own design', (_, display, kind = 'phone') => { expect(deviceKind(display)).toBe(kind); });

describe('four designs from the window alone', () => {
  const original = { w: window.innerWidth, h: window.innerHeight };
  const wide = ['min-width: 768px', 'min-width: 1100px'];
  const at = (width, height, queries) => { window.innerWidth = width; window.innerHeight = height; return probe(queries); };
  afterEach(() => { window.innerWidth = original.w; window.innerHeight = original.h; delete window.getWindowSegments; });

  test('desktop, tablet, small tablet and fold differ in more than their width', () => {
    expect(at(1440, 900, wide)).toEqual({ mode: 'desktop', dual: false, columns: true, wide: true });
    expect(at(1120, 800, wide)).toEqual({ mode: 'desktop', dual: false });
    expect(at(1194, 834, [...wide, 'pointer: coarse'])).toEqual({ mode: 'tablet', dual: false, columns: true });
    expect(at(834, 1194, ['min-width: 768px', 'pointer: coarse'])).toEqual({ mode: 'tablet', dual: false, columns: true, panel: true });
    expect(at(768, 1133, ['min-width: 768px', 'pointer: coarse'])).toEqual({ mode: 'tablet', dual: false, columns: true, panel: true });
    expect(at(844, 390, ['min-width: 768px', 'pointer: coarse'])).toEqual({ mode: 'tablet', dual: false });
    expect(at(884, 720, ['min-width: 768px', 'pointer: coarse'])).toEqual({ mode: 'phone', dual: false, expanded: true, columns: true, fold: true });
  });

  test('half-folded like a book, a fold phone keeps both halves; a tabletop keeps one pane', () => {
    window.getWindowSegments = () => [0, 540].map(x => ({ x, y: 0, width: 520, height: 800 }));
    expect(at(1060, 800, ['min-width: 768px', 'pointer: coarse', 'horizontal-viewport-segments: 2'])).toMatchObject({
      mode: 'phone', posture: 'book', book: { mode: 'phone', columns: true, fold: true, folded: true, dual: false } });
    window.getWindowSegments = () => [0, 370].map(y => ({ x: 0, y, width: 900, height: 350 }));
    expect(at(900, 720, ['min-width: 768px', 'pointer: coarse', 'vertical-viewport-segments: 2']).book).toBeUndefined();
  });
});

test('halves too narrow for a larger text size become one column again', () => {
  const upright = { mode: 'phone', dual: false, expanded: true, columns: true, fold: true };
  expect(layoutForText(upright, 1, 674)).toBe(upright);
  expect(layoutForText(upright, 1.1, 674)).toBe(upright);
  expect(layoutForText(upright, 1.3, 674)).toEqual({ mode: 'phone', dual: false, fold: true });
  expect(layoutForText(upright, 1.3, 884)).toBe(upright);
  const duo = { mode: 'phone', dual: false, expanded: true, columns: true, bars: 'bottom' };
  expect(layoutForText(duo, 1.2, 674)).toEqual({ mode: 'phone', dual: false, bars: 'bottom' });
  const sideways = { mode: 'phone', dual: false, expanded: true, columns: true, rightRail: true, splitChat: true };
  expect(layoutForText(sideways, 1.3, 667)).toEqual({ mode: 'phone', dual: false, expanded: true, rightRail: true, splitChat: true });
  const tablet = { mode: 'tablet', dual: false, columns: true, panel: true };
  expect(layoutForText(tablet, 1.3, 744)).toBe(tablet);
});
