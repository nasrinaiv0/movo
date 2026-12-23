import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { Capacitor } from '@capacitor/core';
import { isGoogleFavicon, originalArtwork, originalOnlyAssets, thirdPartyArtworkAllowed } from './assetRights';
import { resolvePremiumStickerUrl } from './premiumStickers';
import BrandLogo from '../components/BrandLogo';
import { SubIcon } from '../screens/Subscriptions';
import { institutionLogoCandidates, cardNetworkLogoUrl } from './institutions';
import { merchantLogoUrl } from './merchantFavicons';
import { getInstitutionFaviconUrl } from './institutionFavicons';
import FeatureTour, { tourImage } from '../components/FeatureTour';

global.IS_REACT_ACT_ENVIRONMENT = true;
const saved = process.env.REACT_APP_ASSET_POLICY;
afterEach(() => { if (saved === undefined) delete process.env.REACT_APP_ASSET_POLICY; else process.env.REACT_APP_ASSET_POLICY = saved; jest.restoreAllMocks(); });

const favicon = domain => `https://www.google.com/s2/favicons?domain=${domain}&sz=128`;

test('installed iOS fetches icons from Google only and keeps every other original-asset rule', async () => {
  delete process.env.REACT_APP_ASSET_POLICY;
  jest.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(true);
  jest.spyOn(Capacitor, 'getPlatform').mockReturnValue('ios');
  expect(originalOnlyAssets()).toBe(true);
  expect(thirdPartyArtworkAllowed()).toBe(false);
  // The institution's own /favicon.ico stays out: the owner approved Google's icon service, nothing else.
  expect(institutionLogoCandidates('BPI')).toEqual([getInstitutionFaviconUrl('BPI')]);
  for (const url of [getInstitutionFaviconUrl('BPI'), merchantLogoUrl('Starbucks'), cardNetworkLogoUrl('Mastercard')]) expect(isGoogleFavicon(url)).toBe(true);
  expect(institutionLogoCandidates('My cousin.example.com')).toEqual([]);
  // A paid picture chosen on another device is never requested here: MOVO's own Premium art stands in for it.
  await expect(resolvePremiumStickerUrl('Movie/a.webp')).resolves.toMatch(/^\/card-art\/premium-\d\d\.webp$/);
});

test('only the exact Google icon address counts as a Google favicon', () => {
  expect(isGoogleFavicon(favicon('bpi.com.ph'))).toBe(true);
  for (const url of ['http://www.google.com/s2/favicons?domain=a.com', 'https://www.google.com.evil.test/s2/favicons', 'https://www.google.com/s2/favicons/x', 'https://bpi.com.ph/favicon.ico', '/brands/netflix.svg', 'data:image/png;base64,AA', '', undefined]) expect(isGoogleFavicon(url)).toBe(false);
});

test('App Store UI shows Google icons and never a foreign, bundled or inline trademark', () => {
  process.env.REACT_APP_ASSET_POLICY = 'original-only';
  const el = document.createElement('div'), root = createRoot(el);
  act(() => root.render(<><BrandLogo src="https://www.google.com/s2/favicons?domain=bpi.com.ph" fallbackSrcs={['https://bpi.com.ph/favicon.ico']} /><SubIcon sub={{ name: 'Netflix' }} /></>));
  const images = [...el.querySelectorAll('img')];
  expect(images).toHaveLength(2);
  expect(images.every(img => isGoogleFavicon(img.src))).toBe(true);
  // Both icons unavailable: MOVO's own mark and the initial, with no other address tried.
  act(() => images.forEach(img => img.dispatchEvent(new Event('error', { bubbles: true }))));
  expect(el.querySelectorAll('img')).toHaveLength(0);
  expect(el.querySelector('.brand-fallback svg.movo-mark')).not.toBeNull();
  expect(el.querySelector('.sub-icon').textContent).toBe('N');
  act(() => root.unmount());
});

test('original geometry is deterministic, does not include attacker markup, and guide images use no old media', () => {
  process.env.REACT_APP_ASSET_POLICY = 'original-only';
  const image = originalArtwork('saved-selection');
  expect(image).toBe(originalArtwork('saved-selection'));
  expect(image).not.toBe(originalArtwork('another-selection'));
  const svg = decodeURIComponent(originalArtwork('<script>foreign</script>').split(',')[1]);
  expect(svg).not.toContain('<script>');
  expect(svg).not.toContain('href=');
  expect(tourImage('wallet-cards', false)).toMatch(/^data:image\/svg/);
});

describe('Card Style on iPhone offers every category with MOVO’s own pictures only', () => {
  const load = policy => {
    if (policy) process.env.REACT_APP_ASSET_POLICY = policy; else delete process.env.REACT_APP_ASSET_POLICY;
    let modules;
    jest.isolateModules(() => { modules = { ...require('./wallpapers'), ...require('./cardArt'), ...require('./stickers'), ...require('./scenery'), ...require('./homeHero') }; });
    return modules;
  };
  const files = require('../../scripts/card-art/files.json');
  const own = /^\/card-art\/[a-z]+-\d\d(?:-t)?\.(?:webp|mp4)$/;

  test('the list holds only reviewed MOVO files, and each file is packaged and pinned', () => {
    const { WALLPAPER_THEMES, CARD_ART_THEMES } = load('original-only');
    expect(WALLPAPER_THEMES).toBe(CARD_ART_THEMES);
    const used = WALLPAPER_THEMES.flatMap(item => [item.src, item.thumb, item.video].filter(Boolean));
    used.forEach(url => { expect(url).toMatch(own); expect(files[url.slice(1)]).toMatch(/^[0-9a-f]{64}$/); });
    expect(used.map(url => url.slice(1)).sort()).toEqual(Object.keys(files).sort());
    expect(new Set(WALLPAPER_THEMES.map(item => item.id)).size).toBe(WALLPAPER_THEMES.length);
    WALLPAPER_THEMES.forEach(item => { expect(Boolean(item.video)).toBe(item.genre === 'Live'); expect(item.premium).toBe(item.genre === 'Premium'); });
  });

  test('every category on the web is on iPhone too, in the same order', () => {
    expect(load('original-only').WALLPAPER_GENRES).toEqual(['Premium', 'Live', 'Scenery', 'Characters', 'Dark', 'Gaming', 'Nature & Space', 'Minimal']);
    expect(load().WALLPAPER_GENRES).toEqual(load('original-only').WALLPAPER_GENRES);
  });

  test('every picture chosen on another device keeps its id and shows a MOVO picture of its own category', () => {
    const web = load(), phone = load('original-only');
    expect(web.WALLPAPERS.length).toBeGreaterThan(600);
    web.WALLPAPERS.forEach(([key]) => {
      const id = `wp-${key}`, there = web.findSticker(id, []), here = phone.findSticker(id, []);
      expect(there.src).toMatch(/^\/wallpapers\//);
      expect([id, here.id, here.genre]).toEqual([id, id, there.genre]);
      [here.src, here.thumb, here.video].filter(Boolean).forEach(url => expect(url).toMatch(own));
      expect(here.src).toBe(phone.findSticker(id, []).src);
      expect(JSON.stringify(here)).not.toMatch(/witcher|wallpapers/i);
    });
    expect(phone.findSticker('wp-unknown', [])).toBeNull();
  });

  test('a MOVO picture chosen on iPhone looks the same on the web and Android', () => {
    const web = load(), phone = load('original-only');
    phone.CARD_ART_THEMES.forEach(item => expect(web.findSticker(item.id, [])).toEqual(item));
  });

  test('a saved header picture still resolves, and the default is a picture this build may show', () => {
    const { resolveHero, defaultScenery, SCENERIES, scenerySrc, WALLPAPERS } = load('original-only');
    const saved = `wp-${WALLPAPERS.find(row => row[1] === 'Scenery')[0]}`;
    expect(resolveHero(`scenery:${saved}`).background).toMatch(/\/card-art\/scenery-\d\d\.webp/);
    expect(scenerySrc(saved)).toMatch(/^\/card-art\/scenery-/);
    expect(SCENERIES.map(item => item.src)).toContain(defaultScenery().src);
    expect(resolveHero('auto').background).toContain(defaultScenery().src);
  });
});

test('the original-only guide keeps navigation without offering unavailable audio or highlighting fictional UI', () => {
  process.env.REACT_APP_ASSET_POLICY = 'original-only';
  const play = jest.spyOn(window.HTMLMediaElement.prototype, 'play').mockImplementation(() => Promise.resolve());
  const el = document.createElement('div'), root = createRoot(el);
  act(() => root.render(<FeatureTour onDone={jest.fn()} />));
  expect(el.querySelector('.ft-sound')).toBeNull();
  expect(el.querySelector('.ft-sheet').className).toContain('is-whole');
  const next = [...el.querySelectorAll('.ft-actions button')].find(button => button.textContent === 'Next');
  act(() => next.dispatchEvent(new MouseEvent('click', { bubbles: true })));
  expect(el.querySelector('h2').textContent).toBe('Your balance at a glance');
  expect(el.querySelector('.ft-sheet').className).toContain('is-whole');
  expect(el.querySelector('audio').getAttribute('src')).toBeNull();
  expect(play).not.toHaveBeenCalled();
  act(() => root.unmount());
  // with the Glass effect on, the welcome lens draws only MOVO's own code-generated art, never a bundled image
  const lensRoot = createRoot(el);
  act(() => lensRoot.render(<FeatureTour onDone={jest.fn()} glassEffect />));
  expect(el.querySelector('.glass-lens')).not.toBeNull();
  expect(el.querySelector('.glass-lens img')).toBeNull();
  act(() => lensRoot.unmount());
});
