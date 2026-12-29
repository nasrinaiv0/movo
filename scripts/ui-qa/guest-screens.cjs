'use strict';

// Against a local production build only. No hosted APIs, credentials or live financial data.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const { createMovoServer } = require('../serve-movo.cjs');
const { LEGAL_ACCEPTANCE_DATE, LEGAL_VERSION } = require('../../src/lib/legalVersion.js');

const viewports = [[320,568], [375,812], [390,844], [430,932], [768,1024], [1024,768], [1280,800], [1440,900]];
const output = process.env.QA_OUTPUT || '/tmp/movo-guest-screens';

async function check(browser, origin, width, height, theme) {
  const context = await browser.newContext({
    viewport: { width, height }, colorScheme: theme, reducedMotion: 'reduce', serviceWorkers: 'block',
  });
  const errors = [];
  const writes = [];
  const label = width + '-' + theme;
  const pages = new Set();
  await context.route('**/*', route => {
    const request = route.request();
    const url = new URL(request.url());
    if (request.method() !== 'GET') {
      writes.push(request.method() + ' ' + url.pathname);
      return route.abort();
    }
    return url.origin === origin && !url.pathname.startsWith('/api/') ? route.continue() : route.abort();
  });
  await context.addInitScript(({ theme, legalAccepted, legalAcceptedRevision }) => {
    // Returning guest with a single synthetic account. Do not seed a user session or paid tier.
    localStorage.setItem('movo.preferences.scope.v1.guest', JSON.stringify({
      version: 1, ownerId: null, stickers: [], prefs: {
        theme, language: 'en', onboarded: true, tutorialSeen: true, planWelcomeSeen: true,
        logsSeenAt: Date.now(), legalAccepted, legalAcceptedRevision,
      },
    }));
    localStorage.setItem('movo.local.accounts.v1', JSON.stringify([{
      id: '10000000-0000-4000-8000-000000000093', name: 'Everyday cash',
      account_type: 'cash', opening_balance: 100.25, currency: 'PHP',
    }]));
  }, { theme, legalAccepted: LEGAL_ACCEPTANCE_DATE, legalAcceptedRevision: LEGAL_VERSION });
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  page.on('pageerror', error => errors.push(error.message));
  const main = page.locator('main[data-view]');
  const screen = name => page.locator('main[data-view="' + name + '"], aside[aria-label="' + name + '"]');
  const tab = async name => {
    const control = page.locator('nav [data-nav-target="' + name + '"]:visible').first();
    const quickAdd = name === 'NasrinAI' && await control.getAttribute('aria-haspopup') === 'dialog';
    await control.click();
    if (quickAdd) {
      const actions = page.locator('.quick-add-options');
      await actions.getByRole('button', { name: 'Log', exact: true }).waitFor();
      await actions.getByRole('button', { name: 'NasrinAI', exact: true }).click();
    }
    await screen(name).waitFor();
  };
  const capture = async name => {
    await screen(name).waitFor();
    await page.locator('.movo-app.theme-' + theme).waitFor();
    await page.waitForFunction(expected => {
      const view = document.querySelector('main[data-view="' + expected + '"], aside[aria-label="' + expected + '"]');
      return view && !view.inert && view.innerText.trim().length > 8 && !view.querySelector('.skeleton');
    }, name);
    await page.evaluate(() => document.fonts.ready);
    // Even with reduced motion the initial push frame translates the header by 34px.
    // Wait for finite transitions to finish, independent of the layout assertion below.
    await page.waitForFunction(() => !document.querySelector('main[data-view]').getAnimations({ subtree: true }).some(
      animation => (animation.pending || animation.playState === 'running') &&
        Number.isFinite(animation.effect?.getComputedTiming().endTime)
    ));
    const bounds = await screen(name).evaluate(el => {
      const { left, right } = el.getBoundingClientRect();
      return { left, right, width: innerWidth, doc: document.documentElement.scrollWidth, excess: el.scrollWidth - el.clientWidth };
    });
    assert.ok(bounds.left >= -1 && bounds.right <= width + 1 && bounds.doc <= width + 1 && bounds.excess <= 1,
      label + ' ' + name + ' horizontal overflow ' + JSON.stringify(bounds));
    await page.screenshot({ path: path.join(output, label + '-' + name + '.png') });
    pages.add(name);
  };
  try {
    await page.goto(origin, { waitUntil: 'domcontentloaded' });
    // The Home DOM mounts behind the startup shell. Capture only after it is uncovered.
    await page.locator('.home-utility-pill').waitFor();
    await page.locator('#movo-splash, .movo-session-splash').first().waitFor({ state: 'detached' });
    await main.locator('.balance-card .balance-amount').filter({ hasText: '100.25' }).waitFor();
    await capture('Home');
    for (const name of ['Wallet', 'Transactions']) {
      await tab(name);
      await capture(name);
    }
    const destinations = [
      ['Financial planning', 'FinancialPlanning'], ['Cashback', 'Cashback'], ['Friends', 'Friends'],
    ];
    if (await page.locator('nav.desktop-sidebar').isVisible()) {
      // Desktop exposes the destinations directly instead of a Menu tab.
      const side = page.locator('nav.desktop-sidebar');
      for (const [title, name] of [['View profile', 'Profile'], ...destinations, ['Settings', 'Settings']]) {
        await side.getByRole('button', { name: title, exact: true }).click();
        await capture(name);
      }
      await tab('Home');
      await main.getByRole('button', { name: 'Notifications', exact: true }).first().click();
      await capture('Notifications');
    } else {
      await tab('Menu');
      await capture('Menu');
      for (const [title, name] of destinations) {
        await screen('Menu').locator('.menu-tile').filter({ hasText: title }).click();
        await capture(name);
        await tab('Menu');
      }
      for (const name of ['Notifications', 'Settings']) {
        await screen('Menu').getByRole('button', { name, exact: true }).first().click();
        await capture(name);
        await tab('Menu');
      }
    }
    await tab('NasrinAI');
    await capture('NasrinAI');
    assert.equal(pages.size, 10);
    assert.deepEqual(writes, [], 'unexpected network writes');
    assert.deepEqual(errors, [], 'browser errors');
    console.log('PASS', label, pages.size, 'guest screens');
  } catch (error) {
    console.error('FAIL', label, await main.getAttribute('data-view', { timeout: 1500 }).catch(() => 'no view'),
      'after', [...pages], 'errors', errors, 'write count', writes.length);
    await page.screenshot({ path: path.join(output, label + '-failure.png') }).catch(() => {});
    throw error;
  } finally { await context.close(); }
}

async function run() {
  fs.mkdirSync(output, { recursive: true });
  const server = createMovoServer({ buildDir: path.resolve('build') });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = 'http://127.0.0.1:' + server.address().port;
  let browser;
  try {
    browser = await chromium.launch({ executablePath: process.env.OWNER_QA_CHROME, args: ['--disable-dev-shm-usage'] });
    for (const [width, height] of viewports) {
      for (const theme of ['light', 'dark']) await check(browser, origin, width, height, theme);
    }
  } finally {
    await browser?.close();
    server.close();
  }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
