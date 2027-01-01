'use strict';
// Run against the production bundle with Playwright + pngjs. An isolated fictional guest, no external traffic.
// The Android signal is enabled after guest initialization so no native account or vault bridge is required.
const { chromium } = require('playwright');
const { PNG } = require('pngjs');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createMovoServer } = require('../serve-movo.cjs');
const { LEGAL_ACCEPTANCE_DATE, LEGAL_VERSION } = require('../../src/lib/legalVersion.js');

const output = process.env.QA_DIR || '/tmp/movo-android-glass';
const frame = page => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));

// A pattern in the actual app behind the bar. Its white band starts several pixels below the edge.
// Refraction should pull the white into the edge while the same narrow stripes blur into grey in the middle.
async function checkOptics(page) {
  const bar = page.locator('nav.bottom-nav');
  await bar.evaluate(nav => {
    const card = document.createElement('div');
    card.id = 'qa-pattern';
    card.style.cssText = 'position:absolute;inset:0;pointer-events:none;background:linear-gradient(black 0 5px, white 5px 15px, transparent 15px), repeating-linear-gradient(black 0 2px, white 2px 4px)';
    nav.prepend(card);
  });
  const read = async () => {
    const image = PNG.sync.read(await bar.screenshot({ scale: 'css' }));
    // Sample between icons, away from the selected tab.
    const level = y => image.data[4 * (y * image.width + Math.round(image.width * .4))];
    return [level(2), Math.max(...[23, 24, 25, 26].map(level)) - Math.min(...[23, 24, 25, 26].map(level))];
  };
  const refracted = await read();
  const reset = await page.addStyleTag({ content: 'nav.bottom-nav > .dock-lens { backdrop-filter: none !important; }' });
  const flat = await read();
  console.log('Probe [edge brightness, stripe contrast]', { refracted, flat });
  assert.ok(refracted[0] > flat[0] + 30, 'The physical backdrop must bend into the edge');
  assert.ok(refracted[1] < flat[1] * .55, 'The interior must frost the pattern');
  await reset.evaluate(el => el.remove());
  await page.locator('#qa-pattern').evaluate(el => el.remove());
}

async function check(page, origin, theme, width) {
  const failures = [];
  const capture = name => page.screenshot({ path: path.join(output, theme + '-' + name + '.png') });
  page.setDefaultTimeout(12000);
  page.on('pageerror', error => failures.push(error.message));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    return url.origin === origin && !url.pathname.startsWith('/api/') && route.request().method() === 'GET'
      ? route.continue() : route.abort();
  });
  await page.addInitScript(prefs => {
    localStorage.setItem('movo.preferences.scope.v1.guest', JSON.stringify({ version: 1, ownerId: null, stickers: [], prefs }));
    window.starts = 0;
    const Worker = window.Worker;
    window.Worker = class extends Worker {
      constructor(...args) { super(...args); window.starts++; }
    };
  }, { theme, glass: true, clarity: 55, language: 'en', onboarded: true, tutorialSeen: true, planWelcomeSeen: true,
    legalAccepted: LEGAL_ACCEPTANCE_DATE, legalAcceptedRevision: LEGAL_VERSION, homeHero: 'plain' });
  await page.goto(origin);
  await page.locator('.home-utility-pill').waitFor();
  await page.locator('#movo-splash, .movo-session-splash').first().waitFor({ state: 'detached' });
  await page.evaluate(() => { window.androidBridge = {}; });
  await page.locator('.bottom-nav [data-nav-target="Menu"]').tap();
  await page.locator('main[data-view="Menu"]').waitFor();
  await page.locator('.platform-android[data-android-glass] [data-glass="header"][data-lens]').first().waitFor();
  await page.locator('.dock-lens').waitFor();
  await page.waitForTimeout(550);
  assert.equal(await page.locator('canvas[data-lg-canvas]').count(), 0);
  assert.equal(await page.locator('#movo-lens feDisplacementMap').count(), 1);
  assert.equal(await page.locator('.bottom-fade').isVisible(), false);
  await capture('menu');
  await checkOptics(page);

  // Do not re-read the outgoing screen's layout on release. The pointer-down measurement
  // already knows the scroll position and a scroll event can refresh it during a hold.
  await page.evaluate(() => {
    window.oldReads = 0;
    const before = document.querySelector('main.screen');
    const get = Object.getOwnPropertyDescriptor(window, 'scrollY').get;
    let released = false;
    window.addEventListener('pointerup', () => { released = true; }, { once: true, capture: true });
    Object.defineProperty(window, 'scrollY', { configurable: true, get() {
      if (released && before.isConnected) window.oldReads++;
      return get.call(window);
    } });
  });
  await page.locator('.bottom-nav [data-nav-target="Home"]').tap();
  await page.locator('main[data-view="Home"] [data-glass="header"][data-lens]').waitFor();
  const oldReads = await page.evaluate(() => window.oldReads);
  assert.equal(oldReads, 0, 'A touch selection should not force the outgoing screen to lay out');
  await frame(page);
  await capture('home');

  await page.locator('.bottom-nav .nav-center').tap();
  await page.locator('[data-glass="quick-add"][data-lens]').nth(1).waitFor();
  await frame(page);
  await capture('quick-add');
  await page.locator('.quick-add-option').first().tap();
  await page.locator('.sheet[data-glass="sheet"][data-lens]').waitFor();
  await frame(page);
  await capture('sheet');
  await page.keyboard.press('Escape');
  await page.locator('.sheet-backdrop').first().waitFor({ state: 'detached' });
  await page.locator('.home-utility-pill [aria-label="Search"]').tap();
  const field = page.locator('.search-bar input');
  await page.locator('[data-glass="search"][data-lens]').waitFor();
  await field.fill('coffee');
  await page.waitForTimeout(450);
  await capture('search');
  assert.equal(await field.evaluate(input => document.activeElement === input && parseFloat(getComputedStyle(input).fontSize) >= 17), true);
  assert.equal(await page.locator('.search-overlay').evaluate(el => getComputedStyle(el).backgroundColor.startsWith('rgb(')), true);
  assert.ok(await page.locator('.search-clear').evaluate(el => el.offsetWidth >= 44 && el.offsetHeight >= 44));
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
  await page.locator('.search-clear').tap();
  assert.equal(await field.inputValue(), '');
  await page.locator('.search-cancel').tap();
  await page.locator('.search-overlay').waitFor({ state: 'detached' });
  await page.locator('.home-utility-pill [aria-label="Settings"]').tap();
  await page.getByText('Liquid Glass', { exact: true }).first().click();
  const slider = page.getByRole('slider', { name: 'Glass clarity' });
  await slider.scrollIntoViewIfNeeded();
  const starts = await page.evaluate(() => window.starts);
  const image = await page.locator('#movo-lens feImage').elementHandle();
  const original = await image.getAttribute('href');
  await slider.evaluate(async el => {
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    for (const v of [22, 33, 48, 56, 69, 73, 89, 91, 88, 72, 61, 85]) {
      set.call(el, String(v));
      el.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise(resolve => requestAnimationFrame(() => resolve()));
    }
  });
  await frame(page);
  assert.equal(await page.evaluate(() => window.starts), starts);
  assert.equal(await image.evaluate(el => el.isConnected), true);
  assert.equal(await image.getAttribute('href'), original);
  assert.equal(await slider.inputValue(), '85');
  await capture('clarity');
  await page.emulateMedia({ contrast: 'more' });
  await page.locator('.dock-lens').waitFor({ state: 'detached' });
  await page.emulateMedia({ contrast: 'no-preference' });
  await page.locator('.dock-lens').waitFor();
  const toggle = page.getByRole('switch', { name: 'Liquid Glass', exact: true });
  await toggle.tap();
  await page.locator('[data-android-glass], .dock-lens').first().waitFor({ state: 'detached' });
  await toggle.tap();
  await page.locator('[data-android-glass] .dock-lens').waitFor();
  assert.equal(await page.evaluate(() => window.starts), starts);
  assert.deepEqual(failures, []);
  console.log('PASS', theme, width, 'live backdrop, taps, search, clarity, accessibility and glass toggle');
}

async function run() {
  fs.mkdirSync(output, { recursive: true });
  const server = createMovoServer({ buildDir: path.resolve(process.env.MOVO_TEST_BUILD || 'build') });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  let browser;
  try {
    browser = await chromium.launch({ executablePath: process.env.OWNER_QA_CHROME, args: ['--disable-dev-shm-usage', '--enable-unsafe-swiftshader'] });
    for (const [theme, width, deviceScaleFactor] of [['light', 412, 1], ['dark', 360, 2]]) {
      const page = await browser.newPage({ viewport: { width, height: 844 }, deviceScaleFactor, isMobile: true, hasTouch: true, serviceWorkers: 'block', colorScheme: theme });
      await check(page, 'http://127.0.0.1:' + server.address().port, theme, width);
      await page.close();
    }
  } finally {
    await browser?.close();
    server.close();
  }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
