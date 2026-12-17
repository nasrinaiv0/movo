import fs from 'fs';
import path from 'path';
import { createHash } from 'crypto';
import { DEFAULT_TAGLINE, SPLASH_SNAPSHOT, launchCalendar, loadingScreenFor, saveSplashSnapshot, splashSnapshot } from './loadingScreen';

const screen = (patch = {}) => ({ enabled: true, title: 'MOVO Holidays', tagline: '', palette: 'midnight', holiday: true, startsOn: '', endsOn: '', ...patch });
const christmas = { mode: 'auto', theme: 'christmas', startsOn: '', endsOn: '', holidays: ['christmas', 'new_year'] };

test('the standard screen shows unless the owner switched a custom one on, inside its dates', () => {
  expect(loadingScreenFor({}, '2026-12-10')).toBeNull();
  expect(loadingScreenFor({ loading_screen: screen({ enabled: false }) }, '2026-12-10')).toBeNull();
  expect(loadingScreenFor({ loading_screen: screen({ startsOn: '2026-12-20' }) }, '2026-12-10')).toBeNull();
  expect(loadingScreenFor({ loading_screen: screen({ endsOn: '2026-12-01' }) }, '2026-12-10')).toBeNull();
  expect(loadingScreenFor({ loading_screen: { enabled: true, palette: 'neon' } }, '2026-12-10')).toBeNull(); // malformed → default
  const s = loadingScreenFor({ loading_screen: screen(), seasonal_theme: christmas }, '2026-12-10');
  expect(s).toMatchObject({ title: 'MOVO Holidays', tagline: DEFAULT_TAGLINE, palette: 'midnight', colors: { bg: '#0e1630' } });
  expect(s.season.id).toBe('christmas');
  expect(loadingScreenFor({ loading_screen: screen(), seasonal_theme: christmas }, '2026-12-10', { decor: false }).season).toBeNull();
  expect(loadingScreenFor({ loading_screen: screen({ holiday: false }), seasonal_theme: christmas }, '2026-12-10').season).toBeNull();
  expect(loadingScreenFor({ loading_screen: screen({ palette: 'system' }) }, '2026-12-10').colors).toBeNull();
});

test('the device copy lists the next three weeks of decorations with DOM attribute names', () => {
  expect(splashSnapshot({}, '2026-12-10')).toBeNull();
  const snap = splashSnapshot({ loading_screen: screen(), seasonal_theme: christmas }, '2026-12-20');
  expect(snap).toMatchObject({ v: 1, title: 'MOVO Holidays', tagline: DEFAULT_TAGLINE, colors: { bg: '#0e1630' }, from: '', to: '' });
  expect(snap.days['2026-12-20']).toBe('christmas');
  expect(snap.days['2026-12-27']).toBe('new_year');
  expect(snap.days['2027-01-09']).toBeUndefined(); // after New Year's window
  expect(Object.keys(snap.days)).toHaveLength(19);
  expect(Object.keys(snap.decor).sort()).toEqual(['christmas', 'new_year']);
  const attrs = snap.decor.christmas.flatMap(([, a]) => Object.keys(a));
  expect(attrs).toContain('stroke-width');
  expect(attrs.some(k => /[A-Z]/.test(k))).toBe(false);
  expect(splashSnapshot({ loading_screen: screen(), seasonal_theme: christmas }, '2026-12-20', { decor: false }).days).toEqual({});
});

test('the device copy is saved, left alone when unchanged, and removed when switched off', () => {
  const store = new Map();
  const storage = { getItem: k => store.get(k) ?? null, setItem: jest.fn((k, v) => store.set(k, v)), removeItem: k => store.delete(k) };
  const snap = splashSnapshot({ loading_screen: screen() }, '2026-12-10');
  saveSplashSnapshot(snap, storage);
  saveSplashSnapshot(snap, storage);
  expect(storage.setItem).toHaveBeenCalledTimes(1);
  expect(JSON.parse(store.get(SPLASH_SNAPSHOT)).title).toBe('MOVO Holidays');
  saveSplashSnapshot(null, storage);
  expect(store.has(SPLASH_SNAPSHOT)).toBe(false);
  expect(() => saveSplashSnapshot(snap, { getItem() { throw Error('blocked'); } })).not.toThrow();
});

describe('public/splash.js (first frame of the next launch)', () => {
  const source = fs.readFileSync(path.join(__dirname, '../../public/splash.js'), 'utf8');
  const html = '<div id="movo-splash" class="movo-brand-splash" aria-label="Loading MOVO"><svg></svg><span class="w">MOVO</span><span class="s">Money Organizer &amp; Visual Outflow</span></div>';
  const run = () => new Function(source)(); // eslint-disable-line no-new-func
  const pad = n => String(n).padStart(2, '0');
  const now = new Date();
  const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  beforeEach(() => { document.body.innerHTML = html; localStorage.clear(); });
  const el = () => document.getElementById('movo-splash');

  test('applies the saved name, tagline, colours and today\'s decoration', () => {
    const snap = splashSnapshot({ loading_screen: screen({ tagline: 'Happy holidays' }), seasonal_theme: { ...christmas, mode: 'theme', theme: 'new_year' } }, today);
    localStorage.setItem(SPLASH_SNAPSHOT, JSON.stringify(snap));
    run();
    expect(el().querySelector('.w').textContent).toBe('MOVO Holidays');
    expect(el().querySelector('.s').textContent).toBe('Happy holidays');
    expect(el().getAttribute('aria-label')).toBe('Loading MOVO Holidays');
    expect(el().style.getPropertyValue('--mv-splash-bg')).toBe('#0e1630');
    const decor = el().querySelector('svg.movo-splash-decor');
    expect(decor.getAttribute('data-season')).toBe('new_year');
    expect(el().getAttribute('data-season')).toBe('new_year');
    expect(decor.getAttribute('aria-hidden')).toBe('true');
    expect(decor.querySelectorAll('path,circle,rect,ellipse').length).toBeGreaterThan(5);
  });

  test('writes text as text and drops unexpected shapes, attributes and colours', () => {
    localStorage.setItem(SPLASH_SNAPSHOT, JSON.stringify({
      v: 1, title: '<img src=x onerror=alert(1)>', tagline: '', colors: { bg: 'url(javascript:x)', title: '#ffffff' },
      from: '', to: '', days: { [today]: 'new_year' },
      decor: { new_year: [['script', { src: 'x' }], ['circle', { cx: 1, cy: 2, r: 3, onload: 'alert(1)', fill: 'url(#x)', style: 'x' }], ['foreignObject', {}]] },
    }));
    run();
    expect(el().querySelector('.w').textContent).toBe('<img src=x onerror=alert(1)>'.slice(0, 24));
    expect(el().querySelector('img')).toBeNull();
    expect(el().querySelector('.s').textContent).toBe('Money Organizer & Visual Outflow');
    expect(el().style.getPropertyValue('--mv-splash-bg')).toBe('');
    expect(el().style.getPropertyValue('--mv-splash-title')).toBe('#ffffff');
    const decor = el().querySelector('svg.movo-splash-decor');
    expect(decor.children).toHaveLength(1);
    const circle = decor.querySelector('circle');
    expect([...circle.attributes].map(a => a.name).sort()).toEqual(['cx', 'cy', 'r']);
  });

  test('Christmas artwork follows the existing holiday preference and owner holiday toggle', () => {
    const config = { loading_screen: screen(), seasonal_theme: { ...christmas, mode: 'theme' } };
    for (const snapshot of [
      splashSnapshot(config, today, { decor: false }),
      splashSnapshot({ ...config, loading_screen: screen({ holiday: false }) }, today),
      splashSnapshot({ ...config, loading_screen: screen({ enabled: false }) }, today),
    ]) {
      localStorage.clear();
      if (snapshot) localStorage.setItem(SPLASH_SNAPSHOT, JSON.stringify(snapshot));
      run();
      expect(el().hasAttribute('data-season')).toBe(false);
    }
    const active = splashSnapshot(config, today);
    localStorage.setItem(SPLASH_SNAPSHOT, JSON.stringify(active));
    run();
    expect(el().getAttribute('data-season')).toBe('christmas');
    expect(el().querySelector('.w').textContent).toBe('MOVO');
    expect(el().querySelector('.s').textContent).toBe('Merry Christmas');
    expect(el().getAttribute('aria-label')).toBe('Loading MOVO. Merry Christmas');
    expect(el().querySelectorAll('svg')).toHaveLength(1);
    const other = splashSnapshot({ ...config, seasonal_theme: { ...christmas, mode: 'theme', theme: 'new_year' } }, today);
    localStorage.setItem(SPLASH_SNAPSHOT, JSON.stringify(other));
    run();
    expect(el().getAttribute('data-season')).toBe('new_year');
  });

  test('keeps the standard screen outside the dates, for malformed copies and on the owner console', () => {
    const snap = splashSnapshot({ loading_screen: screen() }, today);
    localStorage.setItem(SPLASH_SNAPSHOT, JSON.stringify({ ...snap, from: '2999-01-01' }));
    run();
    expect(el().querySelector('.w').textContent).toBe('MOVO');
    localStorage.setItem(SPLASH_SNAPSHOT, '{not json');
    expect(run).not.toThrow();
    expect(el().querySelector('.w').textContent).toBe('MOVO');
    localStorage.setItem(SPLASH_SNAPSHOT, JSON.stringify({ ...snap, v: 2 }));
    run();
    expect(el().querySelector('.w').textContent).toBe('MOVO');
    localStorage.setItem(SPLASH_SNAPSHOT, JSON.stringify(snap));
    window.history.pushState({}, '', '/owner');
    run();
    window.history.pushState({}, '', '/');
    expect(el().querySelector('.w').textContent).toBe('MOVO');
    run();
    expect(el().querySelector('.w').textContent).toBe('MOVO Holidays');
  });
});

test('the locally bundled full-screen Christmas artwork matches the approved derived assets', () => {
  const html = fs.readFileSync(path.join(__dirname, '../../public/index.html'), 'utf8');
  for (const [name, size, hash] of [
    ['movo-christmas-full.webp', 144368, 'b65b3bb7dfe26509b8d978d690db27dcf15b0d530c0d72038adfeadb7d25c81a'],
    ['movo-christmas-full-tall.webp', 146404, '5a081c3826444c66db6c9ad1abbf11d0e6ba7f483719d3f28e4fba902b419c04'],
  ]) {
    const art = fs.readFileSync(path.join(__dirname, '../../public', name));
    expect(art.subarray(0, 4).toString()).toBe('RIFF');
    expect(art.subarray(8, 12).toString()).toBe('WEBP');
    expect(art.length).toBe(size);
    expect(createHash('sha256').update(art).digest('hex')).toBe(hash);
    expect(html).toContain('url("%PUBLIC_URL%/' + name + '")');
  }
  expect(html).not.toContain('movo-christmas-community.webp');
});

describe('public/splash.js app shell (owner, 2026-12-07)', () => {
  const source = fs.readFileSync(path.join(__dirname, '../../public/splash.js'), 'utf8');
  const html = '<div id="movo-splash" class="movo-brand-splash" aria-label="Loading MOVO"><svg></svg><span class="w">MOVO</span><span class="s">Money Organizer &amp; Visual Outflow</span></div>';
  const run = () => new Function(source)(); // eslint-disable-line no-new-func
  const pad = n => String(n).padStart(2, '0');
  const now = new Date();
  const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  beforeEach(() => { document.body.innerHTML = html; localStorage.clear(); });
  const el = () => document.getElementById('movo-splash');

  test('the standard first frame is the app shell, painted in the saved theme and accent', () => {
    run();
    expect(el().hasAttribute('data-mode')).toBe(false);
    expect(el().hasAttribute('data-theme')).toBe(false);
    localStorage.setItem('movo.preferences.v3', JSON.stringify({ theme: 'dark', accent: 'blue' }));
    document.body.innerHTML = html; run();
    expect(el().getAttribute('data-theme')).toBe('dark');
    expect(el().style.getPropertyValue('--mv-sk-accent')).toBe('#2f6bff');
    localStorage.setItem('movo.preferences.v3', JSON.stringify({ theme: 'orange', accent: 'custom', customColor: '#12ab34' }));
    document.body.innerHTML = html; run();
    expect(el().getAttribute('data-theme')).toBe('light');
    expect(el().style.getPropertyValue('--mv-sk-accent')).toBe('#12ab34');
  });

  test('prefers the current device appearance and never consults private preference scopes', () => {
    localStorage.setItem('movo.preferences.v3', JSON.stringify({ theme: 'dark', accent: 'blue' }));
    localStorage.setItem('movo.preferences.device.v1', JSON.stringify({ theme: 'light', accent: 'red' }));
    const read = jest.spyOn(Storage.prototype, 'getItem');
    try {
      run();
      expect(el().getAttribute('data-theme')).toBe('light');
      expect(el().style.getPropertyValue('--mv-sk-accent')).toBe('#d32f2f');
      expect(read.mock.calls.map(([key]) => key)).toEqual(['movo.preferences.device.v1', SPLASH_SNAPSHOT]);
    } finally { read.mockRestore(); }
  });

  test('a first visit can paint fresh settings over the shell once, without storing anything', () => {
    run();
    const update = snap => el().dispatchEvent(new CustomEvent('movo:launch', { detail: snap }));
    const snap = splashSnapshot({ loading_screen: screen(), seasonal_theme: { ...christmas, mode: 'theme' } }, today);
    update(snap);
    expect(el().getAttribute('data-season')).toBe('christmas');
    expect(el().getAttribute('data-mode')).toBe('brand');
    expect(el().querySelectorAll('svg')).toHaveLength(1);
    update(null);
    expect(el().hasAttribute('data-mode')).toBe(false);
    expect(el().hasAttribute('data-season')).toBe(false);
    expect(el().querySelector('.s').textContent).toBe(DEFAULT_TAGLINE);
    el().classList.add('leaving');
    update(snap);
    expect(el().hasAttribute('data-mode')).toBe(false);
  });

  test('ignores unexpected saved appearance values', () => {
    localStorage.setItem('movo.preferences.v3', JSON.stringify({ theme: 'url(x)', accent: 'custom', customColor: 'red;background:url(x)' }));
    run();
    expect(el().hasAttribute('data-theme')).toBe(false);
    expect(el().style.getPropertyValue('--mv-sk-accent')).toBe('');
    localStorage.setItem('movo.preferences.v3', '{not json');
    document.body.innerHTML = html;
    expect(run).not.toThrow();
    expect(el().hasAttribute('data-theme')).toBe(false);
  });

  test('switches to the branded screen only while the owner screen applies, and on the owner console', () => {
    const snap = splashSnapshot({ loading_screen: screen() }, today);
    localStorage.setItem(SPLASH_SNAPSHOT, JSON.stringify({ ...snap, from: '2999-01-01' }));
    run();
    expect(el().hasAttribute('data-mode')).toBe(false);
    localStorage.setItem(SPLASH_SNAPSHOT, JSON.stringify(snap));
    document.body.innerHTML = html; run();
    expect(el().getAttribute('data-mode')).toBe('brand');
    localStorage.removeItem(SPLASH_SNAPSHOT);
    document.body.innerHTML = html;
    window.history.pushState({}, '', '/owner');
    run();
    window.history.pushState({}, '', '/');
    expect(el().getAttribute('data-mode')).toBe('brand');
  });
});

describe('scheduled launch artwork', () => {
  const today = '2026-12-12';
  const config = {
    loading_screen: screen({ startsOn: '2026-12-03', endsOn: '2026-12-26', tagline: 'Merry Christmas' }),
    seasonal_theme: { ...christmas, mode: 'off' },
  };
  test('scheduled decorations can run on launch while Home remains off', () => {
    expect(loadingScreenFor(config, today)?.season?.id).toBe('christmas');
    expect(splashSnapshot(config, today).days[today]).toBe('christmas');
    expect(loadingScreenFor(config, today, { decor: false }).season).toBeNull();
    expect(loadingScreenFor(config, '2026-12-27')).toBeNull();
    expect(loadingScreenFor({ ...config, loading_screen: screen() }, today).season).toBeNull();
    expect(loadingScreenFor({ ...config, seasonal_theme: { ...config.seasonal_theme, holidays: [] } }, today).season).toBeNull();
    expect(loadingScreenFor({ ...config, seasonal_theme: null }, today).season).toBeNull();
    expect(loadingScreenFor({ ...config, seasonal_theme: { ...christmas, mode: 'theme', startsOn: '2026-12-20' } }, today).season).toBeNull();
  });
});


test('seasonal launch calendar crosses year and hemisphere boundaries without persisting account details', () => {
  const prefs = { country: 'AU', profileName: 'Personal name', fallingSnow: false };
  const snap = launchCalendar({ seasonal_theme: christmas }, '2026-12-22', true, prefs);
  expect(snap.scenes['2026-12-25']).toMatchObject({ landscape:'summer', festival:'christmas' });
  expect(snap.scenes['2027-01-01'].festival).toBe('new_year');
  expect(JSON.stringify(snap)).not.toMatch(/Personal name|country|AU|https?:/);
  expect(launchCalendar({}, '2026-12-22', true, { scenery:'photo' })).toBeNull();
  const winter = launchCalendar({ seasonal_theme: christmas }, '2026-12-22', false, { fallingSnow:false });
  expect(winter.scenes['2026-12-25']).toEqual({ landscape:'winter', festival:undefined, animate:false });
  expect(launchCalendar({}, '2027-02-27', true, {}).scenes['2027-03-01'].landscape).toBe('spring');
});

test('a dated loading campaign cannot bleed branding into the ordinary scenery outside its window', () => {
  const config = { loading_screen: screen({ startsOn:'2026-12-21', endsOn:'2026-12-26', holiday:false }), seasonal_theme:christmas };
  const snap = launchCalendar(config, '2026-12-20', true, {});
  expect(snap.scenes['2026-12-20'].festival).toBe('christmas');
  expect(snap.scenes['2026-12-21'].festival).toBeUndefined();
  expect(snap.scenes['2026-12-27'].festival).toBe('new_year');
});
