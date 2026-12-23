import fs from 'fs';
import path from 'path';
import { SystemBars } from '@capacitor/core';
import { nativePlatform } from './platform';

jest.mock('./platform', () => ({ nativePlatform: jest.fn(() => 'android') }));
jest.mock('@capacitor/core', () => ({
  SystemBars: { setStyle: jest.fn(() => Promise.resolve()) },
  SystemBarType: { StatusBar: 'StatusBar', NavigationBar: 'NavigationBar' },
  SystemBarsStyle: { Dark: 'DARK', Light: 'LIGHT', Default: 'DEFAULT' },
}));

const behind = () => true;
let sync;
const sent = () => SystemBars.setStyle.mock.calls.map(([o]) => `${o.bar}:${o.style}`);
beforeEach(() => {
  document.body.innerHTML = '<main></main>';
  nativePlatform.mockReturnValue('android');
  SystemBars.setStyle.mockReset().mockResolvedValue();
  jest.isolateModules(() => { sync = require('./systemBars').syncSystemBars; });
});

test('the icons follow MOVO, not the phone, and an unchanged theme sends nothing', () => {
  sync(true, { behind });
  expect(sent()).toEqual(['StatusBar:DARK', 'NavigationBar:DARK']);
  sync(true, { behind });
  expect(SystemBars.setStyle).toHaveBeenCalledTimes(2);
  sync(false, { behind });
  expect(sent().slice(2)).toEqual(['StatusBar:LIGHT', 'NavigationBar:LIGHT']);
});

test('the picture Home header keeps light status icons in Light until search or Quick add covers it', () => {
  document.body.innerHTML = '<main><header class="home-hero"></header></main>';
  sync(false, { behind });
  expect(sent()).toEqual(['StatusBar:DARK', 'NavigationBar:LIGHT']);
  document.body.insertAdjacentHTML('beforeend', '<div class="search-overlay"></div>');
  sync(false, { behind });
  expect(sent().slice(2)).toEqual(['StatusBar:LIGHT', 'NavigationBar:LIGHT']);
});

test('opaque system bars, the iPhone app and the website are left alone', () => {
  const none = jest.fn(() => false);
  sync(true, { behind: none });
  sync(false, { behind: none });
  expect(none).toHaveBeenCalledTimes(1); // measured once, not on every render
  sync(true, { remeasure: true }); // jsdom has no inset
  nativePlatform.mockReturnValue('ios'); sync(true, { behind });
  nativePlatform.mockReturnValue('web'); sync(true, { behind });
  expect(SystemBars.setStyle).not.toHaveBeenCalled();
  nativePlatform.mockReturnValue('android'); sync(true, { behind, remeasure: true }); // insets that arrive later still apply
  expect(SystemBars.setStyle).toHaveBeenCalledTimes(2);
});

test('a refused call is tried again', async () => {
  SystemBars.setStyle.mockRejectedValueOnce(new Error('unavailable'));
  sync(true, { behind });
  await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); await Promise.resolve();
  sync(true, { behind });
  expect(SystemBars.setStyle).toHaveBeenCalledTimes(4);
});

test('pages pin their header below the status bar, wide layouts clear a side cutout', () => {
  const css = name => fs.readFileSync(path.join(__dirname, '..', name), 'utf8');
  const pinned = 'html:not(.native-chrome) .movo-app .screen > .screen-header:not(.home-hero)';
  expect(css('LiquidGlass.css')).toContain(`${pinned} { top: env(safe-area-inset-top, 0px); }`);
  expect(css('LiquidGlass.css')).toContain(`${pinned} > .scroll-edge { top: calc(-1 * env(safe-area-inset-top, 0px)); }`);
  const wide = css('AdaptiveLayout.css');
  expect(wide.match(/--side-w: calc\([^;]*var\(--safe-start\)\);/g)).toHaveLength(2);
  // UIKit starts its rail after the safe area: a landscape iPhone page must start after both.
  expect(css('DeviceLayout.css')).toContain('--side-w: calc(var(--native-rail-width, 76px) + var(--safe-start, 0px));');
  expect(wide).toMatch(/padding-inline-end: max\(var\(--workspace-gutter\), var\(--safe-end\)\)/);
});

describe('the clock over the iPhone loading screen', () => {
  const at = html => { document.body.innerHTML = html; return require('./systemBars').launchClockStyle(); };

  test('is light on a dark loading screen, dark on a light one and the window decides otherwise', () => {
    expect(at('<div id="movo-splash" style="--mv-splash-bg: #0f0f0f"></div>')).toBe('DARK');
    expect(at('<div id="movo-splash" style="--mv-splash-bg: #f5f5f8"></div>')).toBe('LIGHT');
    expect(at('<div id="movo-splash" data-season="christmas" style="--mv-splash-bg: #f5f5f8"></div>')).toBe('DARK');
    expect(at('<div class="movo-session-splash" style="--mv-splash-bg: #0e1630"></div>')).toBe('DARK');
    expect(at('<div id="movo-splash" class="leaving" style="--mv-splash-bg: #0f0f0f"></div>')).toBe('DEFAULT');
    expect(at('<main></main>')).toBe('DEFAULT');
  });

  test('is set once, handed back after launch and never touched on Android or the web', () => {
    let clock;
    jest.isolateModules(() => { clock = require('./systemBars').syncLaunchClock; });
    document.body.innerHTML = '<div id="movo-splash" data-season="christmas"></div>';
    nativePlatform.mockReturnValue('android'); clock();
    nativePlatform.mockReturnValue('web'); clock();
    expect(SystemBars.setStyle).not.toHaveBeenCalled();
    nativePlatform.mockReturnValue('ios'); clock(); clock();
    document.body.innerHTML = '<main></main>'; clock(); clock();
    expect(sent()).toEqual(['StatusBar:DARK', 'StatusBar:DEFAULT']);
  });
});
