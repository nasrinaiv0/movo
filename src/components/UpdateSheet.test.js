import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import UpdateSheet from './UpdateSheet';
import { useAppUpdates } from './useAppUpdates';
import { getNativeAppIconState, setNativeAppIcon } from '../lib/native';
import { isNativeApp } from '../lib/platform';

jest.mock('../lib/native', () => ({ getNativeAppIconState: jest.fn(), setNativeAppIcon: jest.fn() }));
jest.mock('../lib/platform', () => ({ ...jest.requireActual('../lib/platform'), isNativeApp: jest.fn() }));
global.IS_REACT_ACT_ENVIRONMENT = true;

let el, root, updates;
const message = { enabled: true, title: 'Holiday update', body: 'Limits now work by week.', tone: 'celebrate' };
const config = (announcement, version = 'v1') => ({ announcement, versions: { announcement: version } });
function Host({ appConfig = {}, appIcon = 'bronze', fireworks = true, clear = true, onHome = true, check }) {
  updates = useAppUpdates({ appConfig, todayKey: '2026-12-23', appIcon, fireworks, check });
  return <UpdateSheet updates={updates} clear={clear} onHome={onHome} />;
}
const show = async (props, wait = 1000) => {
  await act(async () => root.render(<Host {...props} />));
  await act(async () => { jest.advanceTimersByTime(wait); });
};
const tap = async name => { await act(async () => [...document.querySelectorAll('.update-sheet button')].find(b => b.textContent === name).click()); };
const sheet = () => document.querySelector('.update-sheet');
const installed = name => getNativeAppIconState.mockResolvedValue({ supported: true, name });

beforeEach(() => {
  jest.useFakeTimers();
  localStorage.clear();
  isNativeApp.mockReturnValue(true);
  installed('AppIcon-Bronze');
  setNativeAppIcon.mockReset().mockResolvedValue(true);
  el = document.createElement('div'); el.className = 'movo-app'; document.body.appendChild(el);
  const mount = document.createElement('div'); el.appendChild(mount); root = createRoot(mount);
});
afterEach(() => { act(() => root.unmount()); el.remove(); jest.useRealTimers(); });

test.each([['default', false], ['AppIcon-Plain', true]])('standard launcher %s has no seasonal offer or notification', async (name, fireworks) => {
  installed(name);
  await show({ appIcon: 'default', fireworks });
  expect(sheet()).toBeNull();
  expect(updates.notices).toEqual([]);
  expect(setNativeAppIcon).not.toHaveBeenCalled();
});

test('a phone with the other look is asked in the middle of the screen and never changes by itself', async () => {
  await show({ fireworks: false });
  expect(sheet().closest('.sheet-backdrop').classList.contains('center')).toBe(true);
  expect(sheet().getAttribute('role')).toBe('dialog');
  expect(sheet().textContent).toContain('New app icon');
  expect(sheet().querySelector('img').getAttribute('src')).toBe('/shadow/bronze-plain.png');
  expect(sheet().querySelectorAll('.primary-button')).toHaveLength(1);
  expect(setNativeAppIcon).not.toHaveBeenCalled();
  await tap('Use new icon');
  expect(setNativeAppIcon).toHaveBeenCalledWith('AppIcon-Bronze-Plain');
  expect(sheet()).toBeNull();
  expect(updates.notices).toEqual([]);
});

test('turning the fireworks back on offers them again, for the badge icon in use', async () => {
  installed('AppIcon-Gold-Plain');
  await show({ appIcon: 'gold' });
  await tap('Use new icon');
  expect(setNativeAppIcon).toHaveBeenCalledWith('AppIcon-Gold');
});

test('Not now keeps the icon and that look is not offered by itself again; Notifications still can', async () => {
  await show({ fireworks: false });
  await tap('Not now');
  expect(sheet()).toBeNull();
  await show({ fireworks: true });
  await show({ fireworks: false });
  expect(sheet()).toBeNull();
  expect(updates.notices.map(n => n.action)).toEqual(['appIcon']);
  // Opened from Notifications, away from Home.
  await act(async () => updates.openIcon());
  await show({ fireworks: false, onHome: false });
  await tap('Use new icon');
  expect(setNativeAppIcon).toHaveBeenCalledWith('AppIcon-Bronze-Plain');
  expect(sheet()).toBeNull();
});

test('a look that was never turned down is offered when the owner switches to it', async () => {
  installed('AppIcon-Bronze-Plain');
  localStorage.setItem('movo.appIconOffer.dismissed.v1', 'AppIcon-Bronze-Plain');
  await show({ fireworks: true });
  expect(sheet()).not.toBeNull();
});

test('a failed change says so and can be tried again', async () => {
  setNativeAppIcon.mockResolvedValue(false);
  await show({ fireworks: false });
  await tap('Use new icon');
  expect(sheet().querySelector('[role="status"]').textContent).toContain('could not change the app icon');
  expect(sheet().querySelector('.primary-button').disabled).toBe(false);
});

test('no icon is offered on the website, on the current look, on a different icon or on an unsupported phone', async () => {
  installed('AppIcon-Bronze-Plain');
  await show({ fireworks: false });
  expect(sheet()).toBeNull();
  installed('AppIcon-Silver');
  await show({ appIcon: 'gold', fireworks: false });
  expect(sheet()).toBeNull();
  getNativeAppIconState.mockResolvedValue({ supported: false });
  await show({ appIcon: 'bronze', fireworks: false });
  expect(sheet()).toBeNull();
  isNativeApp.mockReturnValue(false); getNativeAppIconState.mockClear();
  await show({ appIcon: 'silver', fireworks: false });
  expect(getNativeAppIconState).not.toHaveBeenCalled();
  expect(updates.notices).toEqual([]);
});

test('changing the icon in Settings withdraws the offer', async () => {
  await show({ fireworks: false, check: 'Home' });
  expect(sheet()).not.toBeNull();
  installed('AppIcon-Bronze-Plain');
  await show({ fireworks: false, check: 'Appearance' });
  expect(sheet()).toBeNull();
  expect(updates.notices).toEqual([]);
});

test('the owner’s message comes first, then the icon; closing one is remembered for that version only', async () => {
  await show({ appConfig: config(message), fireworks: false });
  expect(sheet().textContent).toContain('Holiday update');
  expect(sheet().textContent).toContain('Limits now work by week.');
  expect(document.querySelectorAll('.update-sheet')).toHaveLength(1);
  await tap('Got it');
  expect(sheet()).toBeNull();
  await act(async () => { jest.advanceTimersByTime(1000); });
  expect(sheet().textContent).toContain('New app icon');
  await tap('Not now');
  await show({ appConfig: config(message), fireworks: false });
  expect(sheet()).toBeNull();
  expect(updates.notices.map(n => n.title)).toEqual(['Holiday update', 'New app icon']);
  await show({ appConfig: config(message, 'v2'), fireworks: false });
  expect(sheet().textContent).toContain('Holiday update');
});

test('an update waits for Home and for everything else to close, without counting as seen', async () => {
  isNativeApp.mockReturnValue(false);
  const appConfig = config(message);
  await show({ appConfig, onHome: false });
  expect(sheet()).toBeNull();
  await show({ appConfig }, 100);
  expect(sheet()).toBeNull();
  await act(async () => { jest.advanceTimersByTime(1000); });
  expect(sheet()).not.toBeNull();
  // A bill reminder opens: the update steps aside at once and comes back after it.
  await show({ appConfig, clear: false });
  expect(sheet()).toBeNull();
  await show({ appConfig });
  expect(sheet()).not.toBeNull();
});
