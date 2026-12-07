import React from 'react';
import { createRoot } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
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
    // Standard: the instant app shell, with no names, numbers or records and the status still announced.
    expect(surface().hasAttribute('data-mode')).toBe(false);
    expect(surface().querySelector('.mv-sk').getAttribute('aria-hidden')).toBe('true');
    expect(surface().querySelector('.mv-sk').textContent).toBe('');
    expect(surface().querySelector('.movo-splash-status').textContent).toBe('Loading your workspace');
  } finally { act(() => root.unmount()); node.remove(); }
});
