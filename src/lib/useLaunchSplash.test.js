import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import fs from 'fs';
import path from 'path';
import { useLaunchSplash } from './useLaunchSplash';
import { useAppConfig } from './appConfig';
import { DEFAULTS } from './appConfigRules';
import { SPLASH_SNAPSHOT } from './loadingScreen';

let mockReply;
jest.mock('./supabaseClient', () => ({
  supabase: { from: () => ({ select: () => ({ in: () => mockReply }) }) },
}));

const script = fs.readFileSync(path.join(__dirname, '../../public/splash.js'), 'utf8');
const data = [
  { key: 'loading_screen', updated_at: 'v1', value: { ...DEFAULTS.loading_screen, enabled: true } },
  { key: 'seasonal_theme', updated_at: 'v1', value: { ...DEFAULTS.seasonal_theme, mode: 'theme', theme: 'christmas' } },
];
const today = '2026-12-12';
function Launch({ ready = true }) {
  const { config, launchPending } = useAppConfig();
  useLaunchSplash(config, today, true, ready && !launchPending);
  return null;
}

const advance = ms => act(async () => { jest.advanceTimersByTime(ms); });
let root, el, reply;
beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  jest.useFakeTimers('modern');
  jest.setSystemTime(new Date(2026, 11, 12, 12));
  localStorage.clear();
  document.body.innerHTML = '<div id="movo-splash"><svg></svg><span class="w">MOVO</span><span class="s"></span></div><div id="root"></div>';
  el = document.getElementById('movo-splash');
  new Function(script)(); // eslint-disable-line no-new-func
  mockReply = new Promise(resolve => { reply = () => resolve({ data }); });
  root = createRoot(document.getElementById('root'));
});
afterEach(() => {
  act(() => root.unmount());
  document.body.replaceChildren();
  localStorage.clear();
  jest.useRealTimers();
});

test('an online first launch shows the selected artwork before fading and never bypasses session readiness', async () => {
  act(() => root.render(<Launch ready={false} />));
  await advance(100);
  await act(async () => reply());
  expect(el.dataset.season).toBe('christmas');
  await advance(2000);
  expect(el.isConnected).toBe(true);
  act(() => root.render(<Launch />));
  await advance(401);
  expect(el.isConnected).toBe(false);
});

test('a slow settings response is cached without covering an already opened app', async () => {
  act(() => root.render(<Launch />));
  await advance(650);
  await advance(1);
  expect(el.classList.contains('leaving')).toBe(true);
  await act(async () => reply());
  expect(el.dataset.season).toBeUndefined();
  expect(localStorage.getItem(SPLASH_SNAPSHOT)).toContain('christmas');
  await advance(400);
  expect(el.isConnected).toBe(false);
});

test('a delayed artwork decode gets a visible interval without waiting forever', async () => {
  const old = Image.prototype.decode;
  try {
    Image.prototype.decode = () => new Promise(resolve => setTimeout(resolve, 550));
    act(() => root.render(<Launch />));
    await advance(50);
    await act(async () => reply());
    await advance(550);
    await advance(500);
    expect(el.classList.contains('leaving')).toBe(false);
    await advance(950);
    expect(el.isConnected).toBe(false);
  } finally {
    if (old) Image.prototype.decode = old;
    else delete Image.prototype.decode;
  }
});

test('a stalled image cannot leave an overlay on a ready app', async () => {
  const old = Image.prototype.decode;
  try {
    Image.prototype.decode = () => new Promise(() => {});
    act(() => root.render(<Launch />));
    await advance(20);
    await act(async () => reply());
    expect(el.dataset.season).toBe('christmas');
    await advance(2001);
    expect(el.isConnected).toBe(false);
  } finally {
    if (old) Image.prototype.decode = old;
    else delete Image.prototype.decode;
  }
});
