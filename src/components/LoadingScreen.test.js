import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import fs from 'fs';
import path from 'path';
import LoadingScreen from './LoadingScreen';
import { loadingScreenFor } from '../lib/loadingScreen';
import { t } from '../lib/i18n';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
test('the shared session loading screen exposes only the live holiday and keeps accessible branding', () => {
  const node = document.createElement('div');
  document.body.appendChild(node);
  const root = createRoot(node);
  const config = {
    loading_screen: { enabled: true, title: 'Owner title', tagline: 'Owner tagline', palette: 'system', holiday: true, startsOn: '', endsOn: '' },
    seasonal_theme: { mode: 'theme', theme: 'christmas', startsOn: '', endsOn: '', holidays: ['christmas'] },
  };
  const draw = screen => act(() => root.render(<LoadingScreen screen={screen} theme="dark" status="Loading your workspace" />));
  try {
    draw(loadingScreenFor(config, '2026-12-06'));
    const surface = () => node.querySelector('.movo-brand-splash');
    expect(surface().getAttribute('data-season')).toBe('christmas');
    expect(surface().getAttribute('role')).toBe('status');
    expect(surface().getAttribute('aria-label')).toBe(`MOVO. ${t('Loading…')} ${t('Merry Christmas')}`);
    expect(surface().querySelectorAll('svg')).toHaveLength(1);
    expect(surface().querySelector('.w').textContent).toBe('MOVO');
    expect(surface().querySelector('.s').textContent).toBe('Merry Christmas');
    expect(surface().querySelector('.movo-splash-status').textContent).toBe('Loading your workspace');
    draw(loadingScreenFor(config, '2026-12-06', { decor: false }));
    expect(surface().hasAttribute('data-season')).toBe(false);
    expect(surface().querySelector('.w').textContent).toBe('Owner title');
    expect(surface().querySelector('.s').textContent).toBe('Owner tagline');
    expect(surface().getAttribute('data-mode')).toBe('brand');
    expect(surface().querySelector('.mv-sk')).toBeNull();
    draw(null);
    expect(surface().hasAttribute('data-season')).toBe(false);
    expect(surface().hasAttribute('data-mode')).toBe(false);
    expect(surface().querySelector('.mv-sk, .mv-sk-nav, nav, image')).toBeNull();
    expect(surface().querySelector('svg.loading-mark')).not.toBeNull();
    expect(surface().querySelector('.movo-splash-status').textContent).toBe('Loading your workspace');
  } finally { act(() => root.unmount()); node.remove(); }
});

test('the first frame and the session agree on decorative loading marks and private status', () => {
  const firstFrame = fs.readFileSync(path.join(__dirname, '../../public/index.html'), 'utf8');
  const cold = new DOMParser().parseFromString(firstFrame, 'text/html').getElementById('movo-splash');
  const node = document.createElement('div');
  const root = createRoot(node);
  try {
    act(() => root.render(<LoadingScreen screen={{ title: 'MOVO', tagline: 'Welcome' }} theme="light" status="Loading…" />));
    for (const surface of [cold, node.firstElementChild]) {
      expect(surface.querySelector('svg image, nav, .mv-sk-nav')).toBeNull();
      expect(surface.querySelector('svg.loading-mark')).not.toBeNull();
      expect([...surface.querySelectorAll('svg path')].map(el=>el.getAttribute('d')))
        .toEqual([...cold.querySelectorAll('svg path')].map(el=>el.getAttribute('d')));
      expect(surface.querySelector('.mv-load-dots')).toBeNull();
      const signal = surface.querySelector('svg');
      expect(surface.getAttribute('role')).toBe('status');
      expect(signal.getAttribute('aria-hidden')).toBe('true');
      expect(signal.querySelector('.mv-wallet-palette path')).toBeTruthy();
      expect(signal.textContent).toBe('');
    }
    act(() => root.render(<LoadingScreen theme="light" status="Loading…" />));
    const inks=[...node.querySelectorAll('path, circle')].map(el=>el.getAttribute('fill'));
    expect([...new Set(inks)].sort()).toEqual(['#000000','#10a866','#bcc4ce']);
    expect(node.querySelector('.mv-sk, .mv-sk-nav')).toBeNull();
    expect(node.querySelector('.movo-splash-status').textContent).toBe('Loading…');
  } finally { act(() => root.unmount()); }
});
