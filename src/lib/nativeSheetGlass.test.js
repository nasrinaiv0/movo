import { configureSheetGlass, openGuideGlass, openSearchGlass, openSheetGlass, parseColor, sheetGlassSupported, CAPTURE_TIMEOUT_MS } from './nativeSheetGlass';

const flush = async () => { for (let i = 0; i < 20; i += 1) await Promise.resolve(); };

function makeSheet() {
  const app = document.createElement('div');
  app.className = 'movo-app glass-on'; app.setAttribute('data-appearance', 'light');
  const backdrop = document.createElement('div');
  backdrop.className = 'sheet-backdrop'; backdrop.style.backgroundColor = 'rgba(15, 18, 30, 0.4)';
  const sheet = document.createElement('section');
  sheet.className = 'sheet'; sheet.style.backgroundColor = 'rgb(255, 255, 255)'; sheet.style.borderTopLeftRadius = '30px';
  sheet.getBoundingClientRect = () => ({ left: 0, top: 400, width: 430, height: 532, right: 430, bottom: 932 });
  backdrop.appendChild(sheet); app.appendChild(backdrop); document.body.appendChild(app);
  return { app, backdrop, sheet };
}

function bridge(overrides = {}) {
  return {
    showGuideGlass: jest.fn(async () => ({ shown: true })),
    captureSheetBackdrop: jest.fn(async () => ({ captured: true })),
    showSheetGlass: jest.fn(async () => ({ shown: true })),
    updateSheetGlass: jest.fn(async () => {}),
    hideSheetGlass: jest.fn(async () => {}),
    releaseSheetBackdrop: jest.fn(async () => {}),
    ...overrides,
  };
}

function makeGuide() {
  const app = document.createElement('div');
  app.className = 'movo-app glass-on theme-dark';
  app.style.cssText = '--bg: #0f0f0f; --accent: #086b3a';
  app.innerHTML = '<div class="app-shell"><div class="movo-film" data-mode="watch"><div class="film-layout"><header></header><video></video><section class="film-controls"><button>Play</button></section></div></div></div>';
  document.body.appendChild(app);
  const guide = app.querySelector('.movo-film');
  const controls = guide.querySelector('.film-controls');
  controls.style.borderRadius = '24px';
  controls.getBoundingClientRect = () => ({ left: 14, top: 450, width: 365, height: 206 });
  return { app, guide, controls };
}

test('guide frosts only the measured controls, without capturing or hiding the recording', async () => {
  const native = bridge();
  configureSheetGlass({ platform: 'ios', bridge: native });
  const ui = makeGuide();
  const release = openGuideGlass(ui);
  expect(ui.guide.hasAttribute('data-guide-glass')).toBe(false);
  await flush();
  const payload = native.showGuideGlass.mock.calls[0][0];
  expect(payload).toEqual({
    id: expect.stringMatching(/^guide-\d+$/), x: 14, y: 450, width: 365, height: 206,
    dark: true, radius: 24, base: '#0f0f0f', accent: '#086b3a',
  });
  expect(native.captureSheetBackdrop).not.toHaveBeenCalled();
  expect(document.documentElement.classList.contains('native-sheet-glass')).toBe(false);
  expect(ui.guide.hasAttribute('data-guide-glass')).toBe(true);
  // Time and cue changes must not rebuild the native view.
  ui.controls.querySelector('button').textContent = 'Pause';
  await flush();
  expect(native.showGuideGlass).toHaveBeenCalledTimes(1);
  release();
  expect(native.hideSheetGlass).toHaveBeenCalledWith({ id: payload.id });
  expect(ui.guide.hasAttribute('data-guide-glass')).toBe(false);
  expect(document.documentElement.classList.contains('native-guide-glass')).toBe(false);
});

test.each(['web', 'android'])('%s leaves the guide and all its controls in the browser', async platform => {
  const native = bridge();
  configureSheetGlass({ platform, bridge: native });
  const release = openGuideGlass(makeGuide());
  await flush();
  release();
  expect(native.showGuideGlass).not.toHaveBeenCalled();
  expect(native.hideSheetGlass).not.toHaveBeenCalled();
});

test('guide waits for the entrance and tracks padding-only changes at the outer edge', async () => {
  const native = bridge();
  configureSheetGlass({ platform:'ios', bridge:native });
  const ui = makeGuide();
  const layout = ui.controls.parentElement;
  const original = window.ResizeObserver;
  const observe = jest.fn();
  let resize;
  window.ResizeObserver = class {
    constructor(callback) { resize = callback; }
    observe = observe;
    disconnect() {}
  };
  layout.getAnimations = () => [{ playState:'running', animationName:'intro-arrive' }];
  const release = openGuideGlass(ui);
  try {
    await flush();
    expect(native.showGuideGlass).not.toHaveBeenCalled();
    layout.getAnimations = () => [];
    layout.dispatchEvent(new Event('animationend'));
    await flush();
    expect(native.showGuideGlass).toHaveBeenCalledTimes(1);
    expect(observe).toHaveBeenCalledWith(ui.controls, { box:'border-box' });
    ui.controls.getBoundingClientRect = () => ({ left:14, top:448, width:365, height:208 });
    resize();
    await flush();
    expect(native.showGuideGlass.mock.calls.at(-1)[0]).toMatchObject({ y:448, height:208 });
  } finally {
    release();
    window.ResizeObserver = original;
  }
});

test('guide follows expansion, reading, user glass settings, and Reduce Transparency', async () => {
  const native = bridge();
  configureSheetGlass({ platform: 'ios', bridge: native });
  const ui = makeGuide();
  const root = document.documentElement;
  const release = openGuideGlass(ui);
  await flush();
  ui.controls.getBoundingClientRect = () => ({ left: 14, top: 611, width: 365, height: 103 });
  ui.guide.setAttribute('data-expanded', 'true');
  await flush();
  expect(native.showGuideGlass.mock.calls.at(-1)[0]).toMatchObject({ y: 611, height: 103 });
  ui.guide.removeAttribute('data-expanded');
  ui.guide.dataset.mode = 'read';
  ui.controls.getBoundingClientRect = () => ({ left: 14, top: 100, width: 365, height: 460 });
  await flush();
  expect(native.showGuideGlass.mock.calls.at(-1)[0]).toMatchObject({ y: 100, height: 460 });
  root.classList.add('ios-reduce-transparency');
  await flush();
  expect(ui.guide.hasAttribute('data-guide-glass')).toBe(false);
  root.classList.remove('ios-reduce-transparency');
  await flush();
  expect(ui.guide.hasAttribute('data-guide-glass')).toBe(true);
  ui.app.classList.remove('glass-on');
  await flush();
  expect(ui.guide.hasAttribute('data-guide-glass')).toBe(false);
  release();
});

test('guide stays solid after refusal, while another sheet is open, and after a late success', async () => {
  let finish;
  const native = bridge();
  native.showGuideGlass.mockResolvedValueOnce({ shown: false }).mockImplementationOnce(() => new Promise(done => { finish = done; }));
  configureSheetGlass({ platform: 'ios', bridge: native });
  const ui = makeGuide();
  const release = openGuideGlass(ui);
  await flush();
  expect(ui.guide.hasAttribute('data-guide-glass')).toBe(false);
  const overlay = document.createElement('div');
  overlay.className = 'sheet-backdrop';
  ui.app.appendChild(overlay);
  await flush();
  expect(native.showGuideGlass).toHaveBeenCalledTimes(1);
  overlay.remove();
  await flush();
  release();
  finish({ shown:true });
  await flush();
  expect(document.documentElement.classList.contains('native-guide-glass')).toBe(false);
  expect(native.hideSheetGlass).toHaveBeenCalled();
  expect(native.releaseSheetBackdrop).not.toHaveBeenCalled();
});

afterEach(() => {
  configureSheetGlass(null);
  document.body.innerHTML = '';
  document.documentElement.className = '';
  jest.useRealTimers();
});

test('does nothing outside the iOS app: the sheet is revealed at once and no native call is made', () => {
  const native = bridge();
  configureSheetGlass({ platform: 'web', bridge: native });
  expect(sheetGlassSupported()).toBe(false);
  const { sheet, backdrop } = makeSheet();
  const reveal = jest.fn();
  const glass = openSheetGlass({ sheet, backdrop, reveal });
  expect(reveal).toHaveBeenCalledTimes(1);
  glass.setSuspended(true); glass.release();
  expect(native.captureSheetBackdrop).not.toHaveBeenCalled();
  expect(native.showSheetGlass).not.toHaveBeenCalled();
});

test.each(['id="movo-splash"', 'id="movo-splash" class="leaving"', 'class="movo-session-splash"'])(
  'never freezes the launch surface behind native glass (%s)', async attrs => {
    const native = bridge();
    configureSheetGlass({ platform: 'ios', bridge: native });
    const { sheet, backdrop } = makeSheet();
    document.body.insertAdjacentHTML('afterbegin', `<div ${attrs}></div>`);
    const reveal = jest.fn();
    const early = openSheetGlass({ sheet, backdrop, reveal });
    await flush();
    expect(native.captureSheetBackdrop).not.toHaveBeenCalled();
    expect(reveal).toHaveBeenCalledTimes(1);
    early.release();
    document.body.firstElementChild.remove();
    const next = openSheetGlass({ sheet, backdrop });
    await flush();
    expect(native.captureSheetBackdrop).toHaveBeenCalledTimes(1);
    next.release();
  }
);

test('app and iOS transparency preferences prevent capture and retire an active sheet', async () => {
  const native = bridge();
  configureSheetGlass({ platform: 'ios', bridge: native });
  const { sheet, backdrop, app } = makeSheet();
  app.classList.remove('glass-on');
  expect(sheetGlassSupported()).toBe(false);
  app.classList.add('glass-on');
  document.documentElement.classList.add('ios-reduce-transparency');
  expect(sheetGlassSupported()).toBe(false);
  document.documentElement.classList.remove('ios-reduce-transparency');
  const glass = openSheetGlass({ sheet, backdrop });
  await flush();
  sheet.dispatchEvent(new Event('animationend'));
  await flush();
  expect(backdrop.hasAttribute('data-glass-active')).toBe(true);
  document.documentElement.classList.add('ios-reduce-transparency');
  await flush();
  expect(backdrop.hasAttribute('data-glass-active')).toBe(false);
  expect(native.hideSheetGlass).toHaveBeenCalled();
  glass.release();
});

test('a sheet painted only with a gradient is tinted for its theme, never transparent black', async () => {
  for (const [appearance, tint, dark] of [['light', '#f4f5f8', false], ['dark', '#1b1c1f', true]]) {
    document.body.innerHTML = '';
    const native = bridge();
    configureSheetGlass({ platform: 'ios', bridge: native });
    const { sheet, backdrop, app } = makeSheet();
    app.setAttribute('data-appearance', appearance);
    sheet.style.background = 'none';
    sheet.style.backgroundColor = 'rgba(0, 0, 0, 0)';
    const glass = openSheetGlass({ sheet, backdrop });
    await flush();
    expect(native.showSheetGlass.mock.calls[0][0]).toMatchObject({ tint, dark });
    glass.release();
    await flush();
  }
});

test('captures the page, reveals the sheet, then puts the glass behind it with the sheet colours', async () => {
  const native = bridge();
  configureSheetGlass({ platform: 'ios', bridge: native });
  const { sheet, backdrop } = makeSheet();
  const reveal = jest.fn();
  const glass = openSheetGlass({ sheet, backdrop, reveal });
  expect(reveal).not.toHaveBeenCalled();
  await flush();
  expect(native.captureSheetBackdrop).toHaveBeenCalledWith({ id: expect.stringMatching(/^sheet-\d+$/) });
  expect(reveal).toHaveBeenCalledTimes(1);
  const shown = native.showSheetGlass.mock.calls[0][0];
  expect(shown).toMatchObject({ x: 0, y: 400, width: 430, height: 532, radius: 30, bottomRadius: 0, tint: '#ffffff', dim: '#0f121e', dimAlpha: 0.4, dark: false });
  expect(shown.tintAlpha).toBeGreaterThan(0.5);
  expect(document.documentElement.classList.contains('native-sheet-glass')).toBe(true);
  expect(backdrop.hasAttribute('data-glass-active')).toBe(true);
  glass.release();
  await flush();
  expect(document.documentElement.classList.contains('native-sheet-glass')).toBe(false);
  expect(native.hideSheetGlass).toHaveBeenCalled();
  expect(native.releaseSheetBackdrop).toHaveBeenCalledWith({ id: shown.id });
});

test('dragging or closing returns the sheet to its opaque look; letting go brings the glass back', async () => {
  const native = bridge();
  configureSheetGlass({ platform: 'ios', bridge: native });
  const { sheet, backdrop } = makeSheet();
  const glass = openSheetGlass({ sheet, backdrop, reveal: () => {} });
  await flush();
  glass.setSuspended(true);
  expect(document.documentElement.classList.contains('native-sheet-glass')).toBe(false);
  await flush();
  expect(native.hideSheetGlass).toHaveBeenCalledTimes(1);
  glass.setSuspended(false);
  await flush();
  expect(native.showSheetGlass).toHaveBeenCalledTimes(2);
  expect(document.documentElement.classList.contains('native-sheet-glass')).toBe(true);
  glass.release();
});

test('a refusal (Reduce Transparency, old iOS) or a failed capture keeps the normal sheet', async () => {
  const refused = bridge({ showSheetGlass: jest.fn(async () => ({ shown: false })) });
  configureSheetGlass({ platform: 'ios', bridge: refused });
  let s = makeSheet();
  const a = openSheetGlass({ sheet: s.sheet, backdrop: s.backdrop, reveal: () => {} });
  await flush();
  expect(refused.showSheetGlass).toHaveBeenCalledTimes(1);
  expect(document.documentElement.classList.contains('native-sheet-glass')).toBe(false);
  a.setSuspended(true); a.setSuspended(false); await flush();
  expect(refused.showSheetGlass).toHaveBeenCalledTimes(1); // not retried for this sheet
  a.release();

  const failed = bridge({ captureSheetBackdrop: jest.fn(async () => { throw new Error('no snapshot'); }) });
  configureSheetGlass({ platform: 'ios', bridge: failed });
  s = makeSheet();
  const reveal = jest.fn();
  const b = openSheetGlass({ sheet: s.sheet, backdrop: s.backdrop, reveal });
  await flush();
  expect(reveal).toHaveBeenCalledTimes(1);
  expect(failed.showSheetGlass).not.toHaveBeenCalled();
  b.release();
});

test('a slow capture never holds the sheet back', async () => {
  jest.useFakeTimers();
  const native = bridge({ captureSheetBackdrop: jest.fn(() => new Promise(() => {})) });
  configureSheetGlass({ platform: 'ios', bridge: native });
  const { sheet, backdrop } = makeSheet();
  const reveal = jest.fn();
  const glass = openSheetGlass({ sheet, backdrop, reveal });
  jest.advanceTimersByTime(CAPTURE_TIMEOUT_MS);
  expect(reveal).toHaveBeenCalledTimes(1);
  await flush();
  expect(native.showSheetGlass).not.toHaveBeenCalled();
  glass.release();
});

test('only the topmost sheet has glass; closing it gives the glass back to the one underneath', async () => {
  const native = bridge();
  configureSheetGlass({ platform: 'ios', bridge: native });
  const first = makeSheet();
  const a = openSheetGlass({ sheet: first.sheet, backdrop: first.backdrop, reveal: () => {} });
  await flush();
  expect(first.backdrop.hasAttribute('data-glass-active')).toBe(true);
  const second = makeSheet();
  const b = openSheetGlass({ sheet: second.sheet, backdrop: second.backdrop, reveal: () => {} });
  // The lower sheet returns to its opaque look before the new capture, so the snapshot includes it.
  expect(first.backdrop.hasAttribute('data-glass-active')).toBe(false);
  await flush();
  expect(second.backdrop.hasAttribute('data-glass-active')).toBe(true);
  b.release();
  await flush();
  expect(first.backdrop.hasAttribute('data-glass-active')).toBe(true);
  expect(native.showSheetGlass.mock.calls.at(-1)[0].id).toBe(native.showSheetGlass.mock.calls[0][0].id);
  a.release();
  await flush();
  expect(document.documentElement.classList.contains('native-sheet-glass')).toBe(false);
});

test('a change of window width retires the glass for that sheet', async () => {
  const native = bridge();
  configureSheetGlass({ platform: 'ios', bridge: native });
  const { sheet, backdrop } = makeSheet();
  const glass = openSheetGlass({ sheet, backdrop, reveal: () => {} });
  await flush();
  expect(document.documentElement.classList.contains('native-sheet-glass')).toBe(true);
  const width = window.innerWidth;
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: width + 200 });
  window.dispatchEvent(new Event('resize'));
  expect(document.documentElement.classList.contains('native-sheet-glass')).toBe(false);
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: width });
  glass.release();
});

test('parseColor reads computed rgb() and rgba() values', () => {
  expect(parseColor('rgb(24, 27, 37)')).toEqual({ hex: '#181b25', alpha: 1 });
  expect(parseColor('rgba(0, 0, 0, 0.6)')).toEqual({ hex: '#000000', alpha: 0.6 });
  expect(parseColor('transparent')).toBeNull();
});

test('while a glass sheet hides the page, confirmations and the toast stay visible', () => {
  const fs = require('fs');
  const path = require('path');
  const css = fs.readFileSync(path.join(__dirname, '..', 'App.css'), 'utf8');
  const block = css.slice(css.indexOf('iOS native glass sheets'));
  expect(block).toMatch(/html\.native-sheet-glass \.movo-app\.movo-app \{ visibility: hidden; \}/);
  expect(block).toMatch(/html\.native-sheet-glass \.movo-app\.movo-app \.confirm-layer,\s*html\.native-sheet-glass \.movo-app\.movo-app \.toast \{ visibility: visible; \}/);
});

test('system appearance passes the resolved night theme to UIKit', async () => {
  const native = bridge();
  configureSheetGlass({ platform: 'ios', bridge: native });
  const { app, sheet, backdrop } = makeSheet();
  app.setAttribute('data-appearance', 'system');
  app.classList.add('theme-dark');
  const glass = openSheetGlass({ sheet, backdrop, reveal: jest.fn() });
  await flush();
  expect(native.showSheetGlass).toHaveBeenCalledWith(expect.objectContaining({ dark: true }));
  glass.release();
});

function makeSearch() {
  const app = document.createElement('div');
  app.className = 'movo-app layout-phone glass-on theme-dark';
  app.style.cssText = '--bg: #0f0f0f; --accent: #086b3a';
  app.innerHTML = '<div class="search-overlay" aria-modal="true"><div class="search-panel"><div class="search-top"><div class="search-bar"><input value="private"></div></div></div></div>';
  document.body.appendChild(app);
  const overlay = app.firstElementChild;
  const bar = app.querySelector('.search-bar');
  bar.getBoundingClientRect = () => ({ left:18, top:52, width:270, height:48 });
  return { app, overlay, bar };
}

test('search sends only the rounded frame and palette to UIKit, with no snapshot or query', async () => {
  const native = bridge();
  configureSheetGlass({ platform:'ios', bridge:native });
  const ui = makeSearch();
  const release = openSearchGlass(ui);
  await flush();
  expect(native.showGuideGlass).toHaveBeenCalledWith({
    id:expect.any(String), x:18, y:52, width:270, height:48, radius:24,
    dark:true, base:'#0f0f0f', accent:'#086b3a',
  });
  expect(native.captureSheetBackdrop).not.toHaveBeenCalled();
  expect(ui.overlay.hasAttribute('data-search-glass')).toBe(true);
  const lock = document.createElement('div');
  lock.className = 'lock-screen';
  ui.app.appendChild(lock);
  await flush();
  expect(ui.overlay.hasAttribute('data-search-glass')).toBe(false);
  lock.remove();
  await flush();
  expect(ui.overlay.hasAttribute('data-search-glass')).toBe(true);
  document.documentElement.classList.add('ios-reduce-transparency');
  await flush();
  expect(ui.overlay.hasAttribute('data-search-glass')).toBe(false);
  release();
  expect(document.documentElement.classList.contains('native-search-glass')).toBe(false);
});

test.each(['android', 'web'])('%s search keeps the original field', async platform => {
  const native = bridge();
  configureSheetGlass({ platform, bridge:native });
  const release = openSearchGlass(makeSearch());
  await flush();
  release();
  expect(native.showGuideGlass).not.toHaveBeenCalled();
});

test('a closing phone search cannot reveal a late native surface', async () => {
  let answer;
  const native = bridge({ showGuideGlass:jest.fn(() => new Promise(resolve => { answer = resolve; })) });
  configureSheetGlass({ platform:'ios', bridge:native });
  const ui = makeSearch();
  ui.bar.getAnimations = () => [{ animationName:'search-grow', playState:'running' }];
  const release = openSearchGlass(ui);
  await flush();
  expect(native.showGuideGlass).not.toHaveBeenCalled();
  ui.bar.getAnimations = () => [];
  ui.bar.dispatchEvent(new Event('animationend'));
  ui.overlay.classList.add('closing');
  await flush();
  answer({ shown:true });
  await flush();
  expect(native.hideSheetGlass).toHaveBeenCalledTimes(1);
  expect(ui.overlay.hasAttribute('data-search-glass')).toBe(false);
  release();
});
