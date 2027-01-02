import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import AppIconPicker from './AppIconPicker';
import { setNativeAppIcon } from '../lib/native';
import { isNativeApp } from '../lib/platform';

jest.mock('../lib/native', () => ({ setNativeAppIcon: jest.fn() }));
jest.mock('../lib/platform', () => ({ isNativeApp: jest.fn() }));
global.IS_REACT_ACT_ENVIRONMENT = true;

function render(c) {
  const el = document.createElement('div'); document.body.appendChild(el);
  const root = createRoot(el);
  act(() => root.render(<AppIconPicker c={c} />));
  return { el, cleanup: () => { act(() => root.unmount()); el.remove(); } };
}
const option = (el, name) => Array.from(el.querySelectorAll('.app-icon-option')).find(b => b.querySelector('strong').textContent === name);

test('a Gold subscriber switches the iPhone icon to an unlocked badge; Platinum stays locked with its streak', async () => {
  isNativeApp.mockReturnValue(true); setNativeAppIcon.mockResolvedValue(true);
  const c = { prefs: { appIcon: 'default', streak: { count: 2, best: 2 } }, setPref: jest.fn(), plan: 'pro', openPlans: jest.fn() };
  const { el, cleanup } = render(c);
  expect(option(el, 'Gold').classList.contains('locked')).toBe(false);
  expect(option(el, 'Platinum').textContent).toContain('365-day streak');
  await act(async () => option(el, 'Gold').click());
  expect(c.setPref).toHaveBeenCalledWith('appIcon', 'gold');
  expect(setNativeAppIcon).toHaveBeenCalledWith('AppIcon-Gold');
  await act(async () => option(el, 'Platinum').click());
  expect(c.setPref).toHaveBeenCalledTimes(1);
  expect(el.textContent).toContain('Keep a 365-day streak');
  cleanup();
});

test('without a plan, badge icons are locked and open the plans panel', async () => {
  isNativeApp.mockReturnValue(false);
  const c = { prefs: { appIcon: 'default', streak: { count: 30, best: 30 } }, setPref: jest.fn(), plan: 'free', openPlans: jest.fn() };
  const { el, cleanup } = render(c);
  expect(option(el, 'Bronze').textContent).toContain('Gold or Platinum');
  await act(async () => option(el, 'Bronze').click());
  expect(c.openPlans).toHaveBeenCalled();
  expect(c.setPref).not.toHaveBeenCalled();
  expect(option(el, 'MOVO').getAttribute('aria-checked')).toBe('true');
  cleanup();
});

test('native rejection does not save a false selection; default remains usable', async () => {
  isNativeApp.mockReturnValue(true); setNativeAppIcon.mockReset(); setNativeAppIcon.mockResolvedValue(false);
  const c = { prefs: { appIcon: 'default', streak: { count: 0, best: 0 } }, setPref: jest.fn(), plan: 'pro_plus' };
  const { el, cleanup } = render(c);
  await act(async () => option(el, 'Platinum').click());
  expect(c.setPref).not.toHaveBeenCalled();
  expect(option(el, 'MOVO').getAttribute('aria-checked')).toBe('true');
  expect(el.textContent).toContain('This device could not change the app icon.');
  setNativeAppIcon.mockResolvedValue(true);
  await act(async () => option(el, 'MOVO').click());
  expect(setNativeAppIcon).toHaveBeenLastCalledWith('default');
  expect(c.setPref).toHaveBeenCalledWith('appIcon', 'default');
  cleanup();
});
test('rapid taps cannot overlap two native icon switches', async () => {
  isNativeApp.mockReturnValue(true); setNativeAppIcon.mockReset();
  let finish;
  setNativeAppIcon.mockReturnValue(new Promise(resolve => { finish = resolve; }));
  const c = { prefs: { appIcon: 'default' }, setPref: jest.fn(), plan: 'pro_plus' };
  const { el, cleanup } = render(c);
  act(() => { option(el, 'Gold').click(); option(el, 'Platinum').click(); });
  expect(setNativeAppIcon).toHaveBeenCalledTimes(1);
  expect(c.setPref).not.toHaveBeenCalled();
  await act(async () => finish(true));
  expect(c.setPref).toHaveBeenCalledWith('appIcon', 'gold');
  cleanup();
});

test('browser preference never claims the installed home screen icon changed', async () => {
  isNativeApp.mockReturnValue(false); setNativeAppIcon.mockClear();
  const c = { prefs: { appIcon: 'default' }, setPref: jest.fn(), plan: 'pro_plus' };
  const { el, cleanup } = render(c);
  expect(option(el, 'MOVO').textContent).toContain('Saved');
  expect(el.textContent).toContain('saves your preference only');
  await act(async () => option(el, 'Gold').click());
  expect(c.setPref).toHaveBeenCalledWith('appIcon', 'gold');
  expect(setNativeAppIcon).not.toHaveBeenCalled();
  cleanup();
});

test('launcher previews leave the background clear and indicate the selected and locked choices separately', () => {
  isNativeApp.mockReturnValue(false);
  const { el, cleanup } = render({ prefs: { appIcon: 'default' }, setPref: jest.fn(), plan: 'free' });
  const previews = [...el.querySelectorAll('.app-icon-preview')];
  expect(previews).toHaveLength(5);
  expect(previews.every(p => !p.style.background)).toBe(true);
  expect(option(el, 'MOVO').querySelector('.app-icon-check')).not.toBeNull();
  expect(option(el, 'Bronze').querySelector('.app-icon-lock')).not.toBeNull();
  expect(previews.map(p => p.querySelector('img').getAttribute('src'))).toEqual([
    '/shadow/color-plain.png', '/shadow/bronze.png', '/shadow/silver.png', '/shadow/gold.png', '/shadow/platinum.png',
  ]);
  expect(option(el, 'Bronze').classList.contains('locked')).toBe(true);
  cleanup();
});

test('with the fireworks off, the picker shows and installs the plain icons', async () => {
  isNativeApp.mockReturnValue(true); setNativeAppIcon.mockReset(); setNativeAppIcon.mockResolvedValue(true);
  const c = { prefs: { appIcon: 'default' }, setPref: jest.fn(), plan: 'pro_plus', iconFireworks: false };
  const { el, cleanup } = render(c);
  expect([...el.querySelectorAll('.app-icon-preview img')].map(img => img.getAttribute('src'))).toEqual(
    ['color', 'bronze', 'silver', 'gold', 'platinum'].map(tone => `/shadow/${tone}-plain.png`));
  await act(async () => option(el, 'Platinum').click());
  expect(setNativeAppIcon).toHaveBeenLastCalledWith('AppIcon-Platinum-Plain');
  await act(async () => option(el, 'MOVO').click());
  expect(setNativeAppIcon).toHaveBeenLastCalledWith('AppIcon-Plain');
  cleanup();
});
