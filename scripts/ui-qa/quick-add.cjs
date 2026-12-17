'use strict';

// Against a local production build only. No hosted APIs, credentials or live financial data.
const assert = require('node:assert/strict');
const baseline = process.argv.includes('--baseline');
const path = require('node:path');
const { chromium } = require('playwright');
const { createMovoServer } = require('../serve-movo.cjs');
const { LEGAL_ACCEPTANCE_DATE, LEGAL_VERSION } = require('../../src/lib/legalVersion.js');

const viewports = [[320,568], [390,844], [430,932]];
const output = process.env.QA_OUTPUT || '/tmp/movo-dock-qa';

async function check(browser, origin, width, height, theme) {
  const context = await browser.newContext({
    viewport: { width, height }, colorScheme: theme, reducedMotion: width === 320 ? 'reduce' : 'no-preference', serviceWorkers: 'block',
  });
  const errors = [];
  const writes = [];
  const label = width + '-' + theme;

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
  await page.goto(origin);
  await page.locator('#movo-splash').waitFor({ state: 'detached' });
  const plus = page.locator('.bottom-nav .nav-center');
  await plus.click();
  const actions = page.locator('.quick-add-option');
  await actions.first().waitFor();
  if (!baseline) await page.locator('.quick-add-toggle').waitFor();
  await page.waitForTimeout(550);
  await page.screenshot({ path: path.join(output, label + '.png') });
  if (!baseline) {
    const [left, right] = await Promise.all([actions.first().boundingBox(), actions.last().boundingBox()]);
    const dock = await page.locator('.bottom-nav').boundingBox();
    assert(left.x >= 0 && left.x + left.width < right.x && right.x + right.width <= width);
    assert.equal(left.y, right.y);
    assert.equal(await actions.first().innerText(), 'Log');
    assert.equal(await actions.first().locator('.movo-mark image').getAttribute('href'), '/shadow/white-mark.png');
    assert(await actions.first().locator('.quick-add-plus').isVisible());
    assert.equal(await actions.last().innerText(), 'NasrinAI');
    for (const action of await actions.all()) {
      const box = await action.boundingBox();
      assert(box.width <= 100 && box.height >= 44 && box.height <= 48);
      const glass = action.locator('.quick-add-glass');
      assert((await glass.boundingBox()).height <= 36);
      const effect = await glass.evaluate(e => {
        const style = getComputedStyle(e, '::before');
        return [style.animationName, style.animationIterationCount];
      });
      if (width === 320) assert.equal(effect[0], 'none');
      else assert.deepEqual(effect, ['quick-shimmer', 'infinite']);
      const icon = await action.locator('.quick-add-icon').boundingBox();
      const label = await action.locator('.quick-add-label').boundingBox();
      assert(label.height < 18 && label.x > icon.x + icon.width);
      assert(Math.abs((label.x + label.width + icon.x) / 2 - box.x - box.width / 2) < 1);
    }
    assert(left.height >= 44 && left.y + left.height < dock.y);
    assert.equal(await plus.getAttribute('aria-expanded'), 'true');
    const close = page.locator('.quick-add-toggle');
    const orb = await close.boundingBox();
    const trigger = await plus.boundingBox();
    assert(Math.abs((orb.x + orb.width/2) - (trigger.x + trigger.width/2)) < 2);
    assert(Math.abs((orb.y + orb.height/2) - (trigger.y + trigger.height/2)) < 2);
    if (width === 320) assert.equal(await actions.first().evaluate(b => getComputedStyle(b).animationName), 'none');
    await page.keyboard.press('Escape');
    await close.waitFor({ state: 'detached' });
    assert(await plus.evaluate(b => document.activeElement === b));
    await plus.click();
    await close.click();
    await close.waitFor({ state: 'detached' });
    await plus.click();
    await actions.last().click();
    await page.locator('main[data-view="NasrinAI"]').waitFor();
    await plus.click();
    await actions.first().click();
    await actions.first().waitFor({state:'detached'});
    await page.locator('[role="dialog"]').first().waitFor();
  }
  assert.deepEqual(writes, []);
  assert.deepEqual(errors, []);
  console.log('PASS', label);
  await context.close();
}

(async () => {
  const server = createMovoServer({buildDir: path.resolve(process.env.QA_BUILD || 'build')});
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const browser = await chromium.launch({executablePath: process.env.OWNER_QA_CHROME, args: ['--disable-dev-shm-usage']});
  try {
    for (const [w,h] of viewports) for (const theme of ['light','dark']) {
      await check(browser, 'http://127.0.0.1:' + server.address().port, w, h, theme);
    }
  } finally { await browser.close(); server.close(); }
})().catch(e => {console.error(e); process.exitCode=1;});
