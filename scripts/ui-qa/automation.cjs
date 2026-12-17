// Actual MOVO component rendering using isolated synthetic data; no external requests.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const output = process.env.QA_OUTPUT || '/tmp/movo-actions-ui';
(async () => {
  fs.mkdirSync(output, { recursive: true });
  const server = http.createServer((req, res) => {
    const name = new URL(req.url, 'http://localhost').pathname;
    const file = path.join('/tmp/movo-ui-qa', name === '/' ? 'index.html' : path.basename(name));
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
    const failures = [];
    let count = 0;
    for (const [width,height] of [[320,568],[375,812],[390,844],[768,1024],[1280,800]]) {
      for (const platform of ['web','android']) for (const locale of ['ltr','rtl']) {
        for (const scale of [100,130]) {
          const theme = platform === 'web' ? 'light' : 'dark';
          const id = [width,platform,locale,scale].join('-');
          const page = await browser.newPage({ viewport:{width,height}, reducedMotion:'reduce' });
          page.setDefaultTimeout(5000);
          await page.route('**/*', route => route.request().url().startsWith(origin + '/') ? route.continue() : route.abort());
          await page.goto(origin + '/?' + [theme,locale,platform].join('&'));
          const dialog = page.getByRole('dialog');
          await dialog.waitFor();
          if (locale === 'ltr') {
            await dialog.getByRole('button',{ name:platform === 'android' ? 'Copy setup' : 'Copy prompt' }).waitFor();
          }
          await dialog.locator('.al-more:has(.al-actions) summary').click();
          // Scale computed pixel sizes too, including controls with absolute font sizes.
          await dialog.evaluate((el, percent) => {
            const sizes = Array.from(el.querySelectorAll('*'), node => [node,parseFloat(getComputedStyle(node).fontSize)]);
            for (const [node,size] of sizes) node.style.fontSize = size * percent / 100 + 'px';
          }, scale);
          const actions = dialog.locator('.al-actions button');
          assert.equal(await actions.count(), 4);
          assert.ok(await actions.nth(1).isDisabled());
          await actions.last().scrollIntoViewIfNeeded();
          assert.equal(await dialog.locator('.al-code').evaluate(n => getComputedStyle(n).direction), 'ltr');
          assert.equal(await dialog.evaluate(n => getComputedStyle(n).direction), locale);
          const issues = await dialog.evaluate(el => {
            const errors = [];
            if (el.scrollWidth > el.clientWidth + 1) errors.push('dialog');
            for (const node of el.querySelectorAll('.al-actions button,.al-mode')) {
              const rect = node.getBoundingClientRect();
              if (rect.height < 44 || rect.left < 0 || rect.right > innerWidth ||
                node.scrollWidth > node.clientWidth + 1 || node.scrollHeight > node.clientHeight + 1) {
                errors.push(node.className);
              }
            }
            return errors;
          });
          if (issues.length) failures.push([id, issues]);
          await page.screenshot({path:path.join(output,id+'.png')});
          await page.close();
          count++;
        }
      }
    }
    console.log({count,failures:JSON.stringify(failures)});
    assert.equal(failures.length,0);
  } finally { await browser.close(); server.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
