// Actual MOVO component rendering using isolated synthetic data; no external requests.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const output = process.env.QA_OUTPUT || '/tmp/movo-briefing-ui';
(async () => {
  fs.mkdirSync(output, { recursive: true });
  const server = http.createServer((req, res) => {
    const name = new URL(req.url, 'http://localhost').pathname;
    const file = path.join('/tmp/movo-briefing-qa', name === '/' ? 'index.html' : path.basename(name));
    const types = { '.js':'text/javascript', '.html':'text/html', '.svg':'image/svg+xml', '.png':'image/png', '.webp':'image/webp' };
    fs.readFile(file, (error, data) => {
      res.writeHead(error ? 404 : 200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' });
      res.end(error ? 'Not found' : data);
    });
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch({ executablePath: process.env.OWNER_QA_CHROME });
  try {
    for (const [width,height] of [[320,568],[390,844],[768,1024],[1280,800]]) for (const theme of ['light','dark']) {
      const page = await browser.newPage({ viewport:{width,height}, reducedMotion:'reduce' });
      page.setDefaultTimeout(5000);
      await page.route('**/*', route => route.request().url().startsWith(origin + '/') ? route.continue() : route.abort());
      await page.goto(origin + '/?' + theme);
      const dialog = page.getByRole('dialog');
      await dialog.waitFor();
      await page.evaluate(() => document.fonts.ready);
      // Exercise the web layer only. No UIKit simulator or bridge is emulated.
      if (process.argv.includes('--ios')) {
        await page.evaluate(() => {
          document.documentElement.classList.add('ios-interface');
          document.documentElement.style.setProperty('--ios-button-height', '52px');
        });
        const surface = await dialog.evaluate(async el => {
          const backdrop = el.closest('.sheet-backdrop');
          const root = document.documentElement;
          const fallback = getComputedStyle(el).backgroundColor;
          root.classList.add('native-sheet-glass');
          backdrop.setAttribute('data-glass-active', '');
          await Promise.all(el.getAnimations().map(animation => animation.finished));
          const active = getComputedStyle(el).backgroundColor;
          backdrop.removeAttribute('data-glass-active');
          root.classList.remove('native-sheet-glass');
          await Promise.all(el.getAnimations().map(animation => animation.finished));
          const restored = getComputedStyle(el).backgroundColor;
          return { fallback, active, restored };
        });
        console.log(width, theme, surface);
        const footer = dialog.locator('.sheet-actions');
        await footer.scrollIntoViewIfNeeded();
        await page.screenshot({path:path.join(output,theme + '-' + width + '-footer.png')});
        await dialog.evaluate(el => { el.scrollTop = 0; });
        if (!process.env.QA_BASELINE) {
          assert.equal(surface.active, 'rgba(0, 0, 0, 0)');
          assert.notEqual(surface.fallback, surface.active);
          assert.equal(surface.restored, surface.fallback);
          for (const button of await footer.getByRole('button').all()) {
            assert.ok(await button.evaluate(el => el.clientHeight >= 52 && el.scrollWidth <= el.clientWidth + 1));
          }
        }
      }
      assert.ok(await dialog.evaluate(d => d.scrollWidth <= d.clientWidth + 1));
      await page.screenshot({path:path.join(output,theme + '-' + width + '.png')});
      if (!process.env.QA_BASELINE) {
        assert.equal(await dialog.evaluate(el => el.scrollTop), 0);
        const rows = dialog.locator('.brief-actions section');
        assert.equal(await rows.count(), 3);
        await dialog.getByRole('button',{name:'Dismiss'}).first().click();
        assert.ok(await dialog.evaluate(el => el.contains(document.activeElement)));
        await dialog.getByRole('button',{name:'Snooze until tomorrow'}).first().click();
        assert.equal(await rows.count(), 1);
        await dialog.locator('summary').click();
        await dialog.getByRole('button',{name:'Reset suggestions'}).click();
        assert.equal(await rows.count(), 3);
        await dialog.getByRole('button',{name:'Subscriptions'}).click();
        assert.equal(await rows.count(), 2);
      }
      await page.close();
    }
    console.log('Passed 8 isolated briefing layouts');
  } finally { await browser.close(); server.close(); }
})().catch(error => {console.error(error); process.exitCode=1;});
