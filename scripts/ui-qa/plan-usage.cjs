'use strict';

// Exercise the real header, glass layer and sheet together, using an isolated guest.
const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium, webkit } = require('playwright');
const { createMovoServer } = require('../serve-movo.cjs');
const { LEGAL_ACCEPTANCE_DATE, LEGAL_VERSION } = require('../../src/lib/legalVersion.js');

async function check(browser, origin, width, height, theme) {
  const context = await browser.newContext({
    viewport: { width, height }, hasTouch: true, isMobile: true,
    colorScheme: theme, reducedMotion: 'reduce', serviceWorkers: 'block',
  });
  try {
    await context.route('**/*', route => {
      const request = route.request();
      const url = new URL(request.url());
      return url.origin === origin && !url.pathname.startsWith('/api/') && request.method() === 'GET'
        ? route.continue() : route.abort();
    });
    await context.addInitScript(prefs => {
      localStorage.setItem('movo.preferences.scope.v1.guest', JSON.stringify({
        version: 1, ownerId: null, stickers: [], prefs: { ...prefs, logsSeenAt: Date.now() },
      }));
    }, {
      theme, language: 'en', onboarded: true, tutorialSeen: true, planWelcomeSeen: true,
      legalAccepted: LEGAL_ACCEPTANCE_DATE, legalAcceptedRevision: LEGAL_VERSION,
    });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.setDefaultTimeout(12000);
    await page.goto(origin);
    await page.getByRole('button', { name: 'Settings', exact: true }).first().tap();
    const open = page.getByText('Plan & Usage', { exact: true }).first();
    const sheet = page.locator('.plan-usage-sheet');
    await open.tap();
    await sheet.waitFor();
    assert.equal(await sheet.locator('.plan-usage-current strong').innerText(), 'Free');
    assert.equal(await sheet.getByRole('button', { name: 'Subscribe', exact: true }).count(), 0);
    const manage = sheet.getByRole('button', { name: 'Manage subscription', exact: true });
    await manage.tap();
    for (const url of ['https://apps.apple.com/account/subscriptions',
      'https://play.google.com/store/account/subscriptions?package=com.nasrinai.movo']) {
      assert.ok(await sheet.locator('a[href="' + url + '"]').isVisible());
    }
    await manage.tap();
    await sheet.getByRole('button', { name: 'View plans', exact: true }).tap();
    const panel = page.locator('.plan-panel');
    await panel.getByRole('button', { name: 'Annual', exact: true }).tap();
    await panel.locator('.sheet-close').tap();
    await panel.waitFor({ state: 'hidden' });
    await open.tap();
    // The animated heading can cover the close target in WebKit even when the X is visible.
    await sheet.getByRole('button', { name: 'Close Plan & Usage', exact: true }).tap();
    await sheet.waitFor({ state: 'hidden' });
    assert.deepEqual(errors, []);
    console.log(browser.browserType().name(), width, theme, 'Plan & Usage passed');
  } finally {
    await context.close();
  }
}

async function run() {
  const server = createMovoServer({ buildDir: path.resolve(__dirname, '../../build') });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    const origin = 'http://127.0.0.1:' + server.address().port;
    for (const engine of [webkit, chromium]) {
      const executablePath = engine === chromium ? process.env.OWNER_QA_CHROME : process.env.OWNER_QA_WEBKIT;
      const browser = await engine.launch({ executablePath });
      try {
        await check(browser, origin, 390, 844, 'dark');
        await check(browser, origin, 320, 568, 'light');
      } finally {
        await browser.close();
      }
    }
  } finally {
    server.close();
  }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
