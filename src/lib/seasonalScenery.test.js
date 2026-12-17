import React, { act, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { SEASON_SCENES, effectiveScenery, seasonFor, seasonSceneUrl, seasonalOn } from './seasonalScenery';
import { BACKGROUNDS, SEASON_TILES, scenerySrc } from './scenery';
import { appearancePatch } from './mascotTheme';
import { SceneryPicker } from '../screens/Settings';

const day = (month, date = 15) => new Date(2026, month - 1, date);

describe('seasonFor', () => {
  test('follows meteorological seasons in the north and the tropics', () => {
    expect([12, 1, 2].map(m => seasonFor(day(m), 'PH'))).toEqual(['winter', 'winter', 'winter']);
    expect(seasonFor(day(3, 1), 'US')).toBe('spring');
    expect(seasonFor(day(7), '')).toBe('summer');
    expect(seasonFor(day(10), 'JP')).toBe('autumn');
    expect(seasonFor(day(11, 30), 'de')).toBe('autumn');
  });

  test('flips the seasons south of the equator', () => {
    expect(seasonFor(day(12), 'AU')).toBe('summer');
    expect(seasonFor(day(7), 'nz')).toBe('winter');
    expect(seasonFor(day(4), 'BR')).toBe('autumn');
    expect(seasonFor(day(10), 'ZA')).toBe('spring');
  });
});

describe('seasonal scenery preference', () => {
  test('is on by default and for people who had no background', () => {
    expect(seasonalOn({ scenery: '' })).toBe(true);
    expect(seasonalOn({})).toBe(true);
  });

  test('keeps a background someone already picked until they turn the seasons on', () => {
    expect(seasonalOn({ scenery: 'snow-red' })).toBe(false);
    expect(seasonalOn({ scenery: 'snow-red', seasonalScenery: true })).toBe(true);
    expect(seasonalOn({ scenery: '', seasonalScenery: false })).toBe(false);
  });

  test('rotates all four landscapes without replacing manual grey snow', () => {
    expect(effectiveScenery({ scenery: '' }, day(1))).toBe('season-winter');
    expect(effectiveScenery({ scenery: 'snow-gray' }, day(1))).toBe('snow-gray');
    expect(scenerySrc('snow-gray')).not.toBe(scenerySrc('season-winter'));
    expect(effectiveScenery({ scenery: '' }, day(4))).toBe('season-spring');
    expect(effectiveScenery({ scenery: '', country: 'AU' }, day(1))).toBe('season-summer');
    expect(effectiveScenery({ scenery: '' }, day(9))).toBe('season-autumn');
    expect(effectiveScenery({ scenery: 'photo', seasonalScenery: false }, day(4))).toBe('photo');
    expect(effectiveScenery({ scenery: '', seasonalScenery: false }, day(4))).toBe('');
  });

  test('picking a background by hand stops the seasons', () => {
    expect(appearancePatch({}, 'scenery', 'snow-green', false)).toEqual({ scenery: 'snow-green', seasonalScenery: false });
    expect(appearancePatch({}, 'seasonalScenery', true, false)).toEqual({ seasonalScenery: true });
  });
});

describe('seasonal scenes', () => {
  test('are self-contained SVG data URLs that the scenery layer resolves', () => {
    for (const scene of SEASON_SCENES) {
      const url = scenerySrc(scene.id);
      expect(url).toBe(seasonSceneUrl(scene.season));
      expect(url.startsWith('data:image/svg+xml;charset=utf-8,')).toBe(true);
      const svg = decodeURIComponent(url.slice(url.indexOf(',') + 1));
      // Original art drawn in code: nothing is fetched from elsewhere and nothing runs.
      expect(svg.replace('http://www.w3.org/2000/svg', '')).not.toMatch(/https?:|href|<script|<image|on\w+=/i);
      expect(url.length).toBeLessThan(18000);
      const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
      expect(doc.querySelector('parsererror, animate, filter, foreignObject')).toBeNull();
      expect(doc.querySelector('radialGradient')).not.toBeNull();
    }
    expect(BACKGROUNDS.map(s => s.id)).toEqual(expect.arrayContaining(['season-spring', 'season-summer', 'season-autumn']));
  });

  test('are drawn the same way every time', () => {
    expect(seasonSceneUrl('constructor')).toBe('');
    expect(new Set(SEASON_SCENES.map(s => s.src)).size).toBe(4);
    expect(seasonSceneUrl('autumn')).toBe(seasonSceneUrl('autumn'));
    expect(seasonSceneUrl('spring')).not.toBe(seasonSceneUrl('summer'));
  });

  test('come in season order with a distinct winter scene', () => {
    expect(SEASON_TILES.map(s => [s.season, s.id])).toEqual([
      ['winter', 'season-winter'], ['spring', 'season-spring'], ['summer', 'season-summer'], ['autumn', 'season-autumn'],
    ]);
  });
});

describe('Settings switch', () => {
  let host; let root;
  beforeAll(() => { global.IS_REACT_ACT_ENVIRONMENT = true; });
  beforeEach(() => { host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); });
  afterEach(() => { act(() => root.unmount()); host.remove(); });

  function Harness({ initial }) {
    const [prefs, setPrefs] = useState({ sceneryVisibility: 45, ...initial });
    const setPref = (key, value) => setPrefs(cur => ({ ...cur, ...appearancePatch(cur, key, value, false) }));
    return <><SceneryPicker c={{ prefs, setPref, sceneryPhoto: '', setSceneryPhoto: () => true, snowOn: false }} />
      <output data-testid="prefs">{JSON.stringify({ scenery: prefs.scenery, seasonalScenery: prefs.seasonalScenery })}</output></>;
  }
  const mount = (initial) => act(() => root.render(<Harness initial={initial} />));
  const state = () => JSON.parse(host.querySelector('[data-testid="prefs"]').textContent);
  const toggle = () => host.querySelector('button[role="switch"][aria-label="Seasonal scenery"]');
  const seasons = () => host.querySelector('ol[aria-label="Seasons"]');
  const slider = () => host.querySelector('input[aria-label="Scenery visibility"]');
  const click = (el) => act(() => { el.dispatchEvent(new MouseEvent('click', { bubbles: true })); });

  test('shows the seasons while on, and a hand pick turns them off', () => {
    mount({ scenery: '' });
    expect(toggle().getAttribute('aria-checked')).toBe('true');
    expect(seasons().querySelectorAll('li')).toHaveLength(4);
    expect(seasons().querySelectorAll('[aria-current="true"]')).toHaveLength(1);
    expect(slider().disabled).toBe(false);

    click(host.querySelector('.winter-picks button')); // Red snow, the first winter pick
    expect(state()).toEqual({ scenery: 'snow-red', seasonalScenery: false });
    expect(toggle().getAttribute('aria-checked')).toBe('false');
    expect(seasons()).toBeNull();

    click(toggle());
    expect(state()).toEqual({ scenery: 'snow-red', seasonalScenery: true });
  });

  test('turning the seasons off with no background leaves the page plain', () => {
    mount({ scenery: '' });
    click(toggle());
    expect(state()).toEqual({ scenery: '', seasonalScenery: false });
    expect(slider().disabled).toBe(true);
  });
});
