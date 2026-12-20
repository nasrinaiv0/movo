'use strict';

// Against a local production build only. No hosted APIs, credentials or live financial data.
const assert = require('node:assert/strict');
const baseline = process.argv.includes('--baseline');
const path = require('node:path');
const { chromium } = require('playwright');
const { createMovoServer } = require('../serve-movo.cjs');

const viewports = [[320,568], [390,844], [768,1024], [1280,800]];
const output = process.env.QA_OUTPUT || '/tmp/movo-store-qa';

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
  await context.addInitScript(theme => localStorage.setItem('movo.preferences.device.v1', JSON.stringify({theme, language:'en'})), theme);
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(origin);
  await page.locator('#movo-splash').waitFor({ state: 'detached' });
  if (!baseline) await page.locator('.film-start').click();
  await page.getByRole('button', { name: 'Skip', exact: true }).click();
  if (!baseline) {
    await page.locator('.setup-agreement-check input').check();
    await page.locator('.setup-agreement-accept').click();
  }
  const active = page.locator('.plan-view.is-active');
  await active.waitFor();
  for (const tier of ['pro', 'pro_plus']) {
    await page.locator('.plan-tile.tier-' + tier).click();
    await page.waitForTimeout(400);
    const link = active.locator('a[href="mailto:support@nasrinai.com"]');
    if (!baseline) {
      await link.scrollIntoViewIfNeeded();
      const price = await active.locator('.plan-price').innerText();
      assert.ok(price.includes(tier === 'pro' ? '₱950.00' : '₱1,788.00'), price);
      if (tier === 'pro_plus') assert.doesNotMatch(price, /save/i);
    }
    else await active.locator('.plan-fine').scrollIntoViewIfNeeded();
    const dimensions = await page.locator('.plan-panel').evaluate(sheet => {
      const cta = sheet.querySelector('.plan-cta').getBoundingClientRect();
      return [document.documentElement.scrollWidth <= innerWidth, sheet.scrollWidth <= sheet.clientWidth + 1,
        cta.top >= 0 && cta.bottom <= innerHeight];
    });
    assert.deepEqual(dimensions, [true, true, true]);
    if (width === 390 && theme === 'dark' && tier === 'pro') {
      await page.screenshot({ path: path.join(output, baseline ? 'plan-before.png' : 'plan-after.png') });
    }
  }
  if (!baseline) {
    const privacy = theme === 'light';
    await active.getByRole('button', { name: privacy ? 'Privacy Policy' : 'Terms apply.' }).click();
    await page.locator('.legal-page').waitFor();
    assert.equal(await page.locator('.legal-nav [aria-current="page"]').innerText(), privacy ? 'Privacy Policy' : 'Terms of Service');
  }
  if (!baseline) {
    for (const javaScriptEnabled of [true, false]) {
      const support = await browser.newPage({ viewport: { width, height }, colorScheme: theme, javaScriptEnabled });
      await support.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
      const response = await support.goto(origin + '/support.html');
      assert.equal(response.status(), 200);
      assert.equal(await support.title(), 'MOVO Support');
      await support.getByText('How do I manage a subscription?').click();
      assert.equal(await support.locator('details[open]').count(), 1);
      const overflow = () => support.evaluate(() => document.documentElement.scrollWidth > innerWidth);
      assert.equal(await overflow(), false);
      if (javaScriptEnabled) {
        if (label === '390-dark' || label === '1280-light') {
          await support.screenshot({path: path.join(output, label + '.png'), fullPage: true});
        }
        await support.addStyleTag({content: 'html { font-size: 200% }'});
        assert.equal(await overflow(), false);
      }
      await support.close();
    }
  }
  assert.deepEqual(writes, []);
  assert.deepEqual(errors, []);
  console.log('PASS', label);
  await context.close();
}

(async () => {
  require('node:fs').mkdirSync(output, { recursive: true });
  const server = createMovoServer({buildDir: path.resolve(process.env.QA_BUILD || 'build')});
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const browser = await chromium.launch({executablePath: process.env.OWNER_QA_CHROME, args: ['--disable-dev-shm-usage']});
  try {
    for (const [w,h] of viewports) for (const theme of ['light','dark']) {
      await check(browser, 'http://127.0.0.1:' + server.address().port, w, h, theme);
    }
  } finally { await browser.close(); server.close(); }
})().catch(e => {console.error(e); process.exitCode=1;});
