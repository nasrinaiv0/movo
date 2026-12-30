'use strict';

// Run with a separate Playwright install. Only serve local disclosure pages and fonts.
const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium, webkit, devices } = require('playwright');
const { createMovoServer } = require('../serve-movo.cjs');

async function check(browser, device, origin) {
  const context = await browser.newContext({ ...devices[device], serviceWorkers: 'block' });
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    return url.origin === origin && route.request().method() === 'GET' && !url.pathname.startsWith('/api/')
      ? route.continue() : route.abort();
  });
  const page = await context.newPage();
  const failures = [];
  for (const route of ['/support.html', '/account-deletion.html', '/privacy', '/terms']) {
    const response = await page.goto(origin + route);
    assert.equal(response.status(), 200, route);
    assert.equal(await page.locator('main h1').count(), 1, route);
    if (route === '/support.html') {
      await page.getByText('How do I delete my account?', { exact: true }).click();
      const link = page.getByText('account deletion instructions', { exact: true });
      assert.equal(await link.getAttribute('href'), '/account-deletion.html');
      assert.ok(await link.isVisible());
    }
    if (route === '/account-deletion.html') {
      assert.equal(await page.locator('a.action').getAttribute('href'), 'https://movo.nasrinai.com/');
      assert.ok(await page.locator('a[href^="mailto:support@nasrinai.com"]').isVisible());
    }
    for (const width of [320, 390, 430, 768]) {
      await page.setViewportSize({ width, height: 800 });
      for (const percent of [100, 200]) {
        const bad = await page.evaluate(async ({ width, percent }) => {
          document.documentElement.style.fontSize = percent + '%';
          await document.fonts.load('1rem "Nunito Variable"');
          await document.fonts.ready;
          const main = document.querySelector('main');
          const boxes = [main, ...main.querySelectorAll('a, h1, h2, p, summary, li')];
          const clipped = boxes.filter(node => [...node.getClientRects()].some(
            rect => rect.left < -1 || rect.right > width + 1
          ));
          if (document.documentElement.scrollWidth > width + 1) clipped.push(document.documentElement);
          return [...new Set(clipped.map(node => node.tagName))];
        }, { width, percent });
        if (bad.length) failures.push({ device, route, width, percent, bad });
        if (process.env.QA_OUTPUT && width === 320) {
          const name = [browser.browserType().name(), route.slice(1), percent].join('-');
          await page.screenshot({ path: path.join(process.env.QA_OUTPUT, name + '.png'), scale: 'css' });
        }
      }
    }
  }
  await context.close();
  return failures;
}

async function run() {
  const server = createMovoServer({ buildDir: path.resolve(__dirname, '../../public') });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = 'http://127.0.0.1:' + server.address().port;
  try {
    const failures = [];
    for (const [engine, device] of [[webkit, 'iPhone 14'], [chromium, 'Pixel 7']]) {
      const executablePath = engine === chromium ? process.env.OWNER_QA_CHROME : undefined;
      const browser = await engine.launch({ executablePath });
      try {
        failures.push(...await check(browser, device, origin));
      } finally {
        await browser.close();
      }
    }
    assert.equal(failures.length, 0, JSON.stringify(failures));
    console.log('Store pages fit in WebKit and Chromium at all four widths and both text sizes.');
  } finally {
    server.close();
  }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
