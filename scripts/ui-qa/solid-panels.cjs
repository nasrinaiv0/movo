// Render the real components with synthetic records; block every external request.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const output = process.env.QA_OUTPUT || '/tmp/movo-solid-panels';
(async () => {
  fs.mkdirSync(output, { recursive: true });
  const server = http.createServer((req, res) => {
    const name = new URL(req.url, 'http://localhost').pathname;
    const file = path.join('/tmp/movo-ui-qa', name === '/' ? 'index.html' : path.basename(name));
    fs.readFile(file, (error, data) => {
      res.writeHead(error ? 404 : 200, { 'Content-Type': file.endsWith('.js') ? 'text/javascript' : file.endsWith('.html') ? 'text/html' : 'application/octet-stream' });
      res.end(error ? 'Not found' : data);
    });
  });
  await new Promise(resolve => server.listen(4175, '127.0.0.1', resolve));
  const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || '/usr/bin/chromium', args: ['--no-sandbox'] });
  const errors = [], results = [];
  try {
    for (const width of [320, 390, 430, 768, 1280]) for (const mode of ['light', 'dark']) {
      const page = await browser.newPage({ viewport: { width, height: 844 }, reducedMotion: 'reduce' });
      page.on('pageerror', error => errors.push(error.message));
      await page.route('**/*', route => route.request().url().startsWith('http://127.0.0.1:4175/') ? route.continue() : route.abort());
      await page.route('**/api/purchases/entitlements', route => route.fulfill({ json: { active: true, tier: 'pro_plus', expiresAt: '2027-11-09T00:00:00Z' } }));
      for (const screen of ['menu', 'usage', 'planning']) {
        await page.goto(`http://127.0.0.1:4175/?screen=${screen}&mode=${mode}`, { waitUntil: 'networkidle' });
        await page.locator('.movo-app').waitFor({timeout: 5000}).catch(error => { throw new Error(JSON.stringify({errors, cause:error.message})); });
        await page.evaluate(width => {
          document.querySelector('.movo-app').classList.add(width >= 1024 ? 'layout-desktop' : width >= 768 ? 'layout-tablet' : 'layout-phone');
        }, width);
        if (screen === 'menu') {
          assert.equal(await page.locator('.menu-tile strong', { hasText: /^Plans$|^Limits$/ }).count(), 0);
          assert.equal(await page.locator('.menu-tile strong', { hasText: 'Financial planning' }).count(), 1);
        }
        if (screen === 'planning') {
          await page.locator('.fp-plans-limits').click();
          await page.getByRole('dialog', { name: 'Budgets and plans' }).waitFor();
          await page.getByRole('button', { name: 'Limits', exact: true }).click();
          await page.getByRole('button', { name: 'Account & merchant limits', exact: true }).waitFor();
          await page.getByRole('button', { name: 'Plans', exact: true }).click();
          await page.getByRole('button', { name: 'Add plan', exact: true }).waitFor();
        }
        const measure = await page.evaluate(() => {
          const dialog = document.querySelector('[role=dialog]');
          const style = dialog && getComputedStyle(dialog), rect = dialog?.getBoundingClientRect();
          const close = dialog?.querySelector('.sheet-close');
          const hitArea = button => {
            const r = button.getBoundingClientRect();
            const x = r.left + r.width / 2, y = r.top + r.height / 2;
            // The close glyph has expanded hit padding. Test the actual clickable area.
            return [-21.5, 0, 21.5].every(d =>
              button.contains(document.elementFromPoint(x + d, y)) &&
              button.contains(document.elementFromPoint(x, y + d)));
          };
          return { overflow: document.documentElement.scrollWidth > innerWidth, dialog: dialog && {
            bg: style.backgroundColor, image: style.backgroundImage, blur: style.backdropFilter,
            x: rect.x, right: rect.right, y: rect.y, bottom: rect.bottom, scroll: dialog.scrollWidth, width: dialog.clientWidth,
            reachable: close && hitArea(close)
          }};
        });
        assert.equal(measure.overflow, false, JSON.stringify({ width, mode, screen, measure }));
        if (screen !== 'menu') assert.ok(measure.dialog, 'Expected ' + screen + ' dialog');
        if (measure.dialog) {
          const d = measure.dialog;
          const base = mode === 'dark' ? 'rgb(27, 28, 31)' : 'rgb(244, 245, 248)';
          const top = mode === 'dark' ? 'rgb(30, 31, 34)' : 'rgb(247, 248, 250)';
          assert.equal(d.bg, base);
          assert.equal(d.image, 'linear-gradient(' + top + ', ' + base + ' 150px)');
          assert.equal(d.blur, 'none');
          assert.ok(d.x >= 0 && d.right <= width + 1 && d.y >= 0 && d.bottom <= 845, JSON.stringify(d));
          assert.ok(d.scroll <= d.width + 1, JSON.stringify({width,mode,screen,d,wide:await page.locator('[role=dialog] *').evaluateAll(es=>es.filter(e=>e.getBoundingClientRect().right>innerWidth-16).map(e=>({tag:e.tagName,cls:e.className,width:e.getBoundingClientRect().width,text:e.textContent?.slice(0,65)})).slice(0,15))}));
          assert.equal(d.reachable, true, 'Close must have a 44px hit target');
        }
        results.push({ width, mode, screen, ...measure });
        if (width === 390 || width === 320) await page.screenshot({ path: `${output}/${width}-${screen}-${mode}.png`, fullPage: true });
        if (screen === 'usage') {
          // A tier badge can overlap the price without increasing dialog.scrollWidth.
          // Exercise long localized text in the fixture only, after the normal screenshot.
          const overlaps = await page.evaluate(() => {
            const dialog = document.querySelector('[role=dialog]');
            const rows = [...dialog.querySelectorAll('.plan-tier-prices li')];
            if (rows.length !== 2) throw Error('Expected both plan tiers');
            const issues = [];
            for (const row of rows) {
              const amounts = row.querySelectorAll('.plan-tier-amounts span');
              if (amounts.length !== 2) throw Error('Expected monthly and annual prices');
              const check = phase => {
                for (const part of row.querySelectorAll('.plan-tier-name strong, .plan-tier-name em')) {
                  const label = part.getBoundingClientRect();
                  for (const amount of amounts) {
                    const price = amount.getBoundingClientRect();
                    if (price.left < label.right && price.right > label.left &&
                        price.top < label.bottom && price.bottom > label.top) issues.push(phase + ' overlap');
                  }
                }
                if (dialog.scrollWidth > dialog.clientWidth + 1) issues.push(phase + ' overflow');
              };
              check('regular');
              amounts.forEach((amount, i) => {
                const value = amount.querySelector('b');
                value.textContent = '123.456.789,00 IDR';
                amount.replaceChildren(value, i ? ' Jahresabonnement' : ' Monatsabonnement');
                amount.style.fontSize = '16px';
              });
              check('long');
            }
            return issues;
          });
          assert.deepEqual(overlaps, [], JSON.stringify({ width, mode, overlaps }));
        }
        if (measure.dialog) {
          await page.locator('[role=dialog] .sheet-close').click();
          await page.locator('[role=dialog]').waitFor({state: 'hidden'});
        }
      }
      await page.close();
    }
    assert.deepEqual(errors, []);
    fs.writeFileSync(`${output}/results.json`, JSON.stringify({ results, errors }, null, 2));
    console.log(`${results.length} rendered navigation, solid-surface and responsive checks passed.`);
  } finally { await browser.close(); server.close(); }
})().catch(error => { console.error(error); process.exit(1); });
