import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import AppIconOffer from './AppIconOffer';
import { getNativeAppIconState, setNativeAppIcon } from '../lib/native';
import { isNativeApp } from '../lib/platform';

jest.mock('../lib/native', () => ({ getNativeAppIconState: jest.fn(), setNativeAppIcon: jest.fn() }));
jest.mock('../lib/platform', () => ({ isNativeApp: jest.fn() }));
global.IS_REACT_ACT_ENVIRONMENT = true;

let el, root;
const show = async props => { await act(async () => root.render(<AppIconOffer {...props} />)); };
const installed = name => getNativeAppIconState.mockResolvedValue({ supported: true, name });
beforeEach(() => {
  localStorage.clear();
  isNativeApp.mockReturnValue(true);
  setNativeAppIcon.mockReset().mockResolvedValue(true);
  el = document.createElement('div'); document.body.appendChild(el); root = createRoot(el);
});
afterEach(() => { act(() => root.unmount()); el.remove(); });

test('a phone with the other look is offered the current one and never changes by itself', async () => {
  installed('default');
  await show({ appIcon: 'default', fireworks: false });
  expect(el.textContent).toContain('New app icon');
  expect(el.querySelector('img').getAttribute('src')).toBe('/shadow/color-plain.png');
  expect(setNativeAppIcon).not.toHaveBeenCalled();
  await act(async () => el.querySelector('.app-icon-offer-use').click());
  expect(setNativeAppIcon).toHaveBeenCalledWith('AppIcon-Plain');
  expect(el.innerHTML).toBe('');
});

test('turning the fireworks back on offers them again, for the badge icon in use', async () => {
  installed('AppIcon-Gold-Plain');
  await show({ appIcon: 'gold', fireworks: true });
  await act(async () => el.querySelector('.app-icon-offer-use').click());
  expect(setNativeAppIcon).toHaveBeenCalledWith('AppIcon-Gold');
});

test('closing the card keeps the icon until the owner changes the look again', async () => {
  installed('default');
  await show({ appIcon: 'default', fireworks: false });
  await act(async () => el.querySelector('.home-announcement-close').click());
  expect(el.innerHTML).toBe('');
  await show({ appIcon: 'default', fireworks: true });
  await show({ appIcon: 'default', fireworks: false });
  expect(el.innerHTML).toBe('');
  installed('AppIcon-Plain');
  await show({ appIcon: 'default', fireworks: true });
  expect(el.querySelector('.app-icon-offer')).not.toBeNull();
  expect(setNativeAppIcon).not.toHaveBeenCalled();
});

test('a failed change says so and can be tried again', async () => {
  installed('default'); setNativeAppIcon.mockResolvedValue(false);
  await show({ appIcon: 'default', fireworks: false });
  await act(async () => el.querySelector('.app-icon-offer-use').click());
  expect(el.querySelector('[role="status"]').textContent).toContain('could not change the app icon');
  expect(el.querySelector('.app-icon-offer-use').disabled).toBe(false);
});

test('nothing shows on the website, on the current look, on a different icon or on an unsupported phone', async () => {
  installed('AppIcon-Plain');
  await show({ appIcon: 'default', fireworks: false });
  expect(el.innerHTML).toBe('');
  installed('AppIcon-Silver');
  await show({ appIcon: 'gold', fireworks: false });
  expect(el.innerHTML).toBe('');
  getNativeAppIconState.mockResolvedValue({ supported: false });
  await show({ appIcon: 'bronze', fireworks: false });
  expect(el.innerHTML).toBe('');
  isNativeApp.mockReturnValue(false); getNativeAppIconState.mockClear();
  await show({ appIcon: 'silver', fireworks: false });
  expect(getNativeAppIconState).not.toHaveBeenCalled();
});
