const { chromium } = require('playwright');
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), http = require('node:http');
const { execFileSync } = require('node:child_process');
const head = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
assert.equal(head, process.env.MOVO_EXPECTED_HEAD || head);
const out = process.env.QA_OUTPUT || '/tmp/movo-recognition-evidence';
const names = ["Edwin Mitchell Agayan","El John Aranas Tindogan","John Sheldon Medalla","Greg Calibo Lidasan","Rasty Pacultad","Herbert Baylon","Zoren Gales","Edel Vise Cordero","Queenie Rose Vaporoso","Ashley Andre Candido","Kashmier Abubakar","Malaija Abubakar"];
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const file = path.join('/tmp/movo-ui-qa', url.pathname === '/' ? 'index.html' : path.basename(url.pathname));
    const mime = { '.html': 'text/html', '.js': 'text/javascript', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml' };
    fs.readFile(file, (error, data) => { res.writeHead(error ? 404 : 200, { 'Content-Type': mime[path.extname(file)] || 'application/octet-stream' }); res.end(error ? 'Not found' : data); });
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = 'http://127.0.0.1:' + server.address().port;
  let browser;
  const results = [];
  try {
    browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
    for (const [width,height] of [[320,568],[390,844],[768,1024],[1280,900]]) for (const mode of ['light','dark']) {
      const page = await browser.newPage({ viewport: { width,height }, colorScheme: mode, reducedMotion: 'reduce' });
      const errors = [];
      page.on('pageerror', e => errors.push(e.message));
      await page.route('**/*', route => route.request().url().startsWith(origin + '/') ? route.continue() : route.abort());
      await page.goto(origin + '/?mode=' + mode);
      await page.getByRole('searchbox', { name: 'Search settings' }).fill('recognition');
      const row = page.getByRole('button', { name: 'Launch Contributors', exact: true });
      await row.waitFor();
      await page.screenshot({ path: path.join(out, width+'-'+mode+'-settings.png') });
      await row.click();
      const dialog = page.getByRole('dialog', { name: 'Launch Contributors' });
      await dialog.waitFor();
      assert.equal(await dialog.locator('.sheet-title').count(), 0);
      assert.equal(await dialog.locator('.launch-celebration-kicker').textContent(), 'MOVO Launch Recognition');
      // Measure the settled sheet: wait for its opening animation and lazily loaded styles, then for two identical
      // layout frames, so a slow runner never measures a half-drawn card. The assertion itself is unchanged.
      await page.waitForFunction(() => document.getAnimations().every(a => a.playState !== 'running'), null, { timeout: 10000 });
      const boxes = () => dialog.evaluate(el => ['.sheet-close', '.launch-celebration'].map(sel => {
        const r = el.querySelector(sel)?.getBoundingClientRect();
        return r ? [r.x, r.y, r.width, r.height].map(Math.round).join(',') : '';
      }).join('|'));
      for (let i = 0, last = ''; i < 40; i++) {
        const now = await boxes();
        if (now && now === last) break;
        last = now;
        await page.waitForTimeout(100);
      }
      const close = await dialog.locator('.sheet-close').boundingBox();
      const hero = await dialog.locator('.launch-celebration').boundingBox();
      assert.ok(close && hero && hero.y >= close.y + close.height, 'Close control must not overlap recognition card');
      await page.locator('.launch-mascot').evaluateAll(imgs => Promise.all(imgs.map(img => img.decode())));
      assert.deepEqual(await dialog.locator('.launch-name').allTextContents(), names);
      assert.deepEqual(await dialog.locator('.launch-roster-trophy').allTextContents(), names.map(() => '🏆'));
      assert.deepEqual(await dialog.locator('.launch-mascot').evaluateAll(imgs => imgs.map(img => img.dataset.launchSign)), ['libra', 'aquarius', 'gemini', 'leo']);
      assert.ok(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
      await page.screenshot({ path: path.join(out, width+'-'+mode+'-recognition.png') });
      await dialog.locator('.launch-name').last().scrollIntoViewIfNeeded();
      await page.screenshot({ path: path.join(out, width+'-'+mode+'-roster-end.png') });
      await page.keyboard.press('Escape');
      await dialog.waitFor({ state: 'detached' });
      assert.ok(await row.evaluate(el => document.activeElement === el));
      assert.deepEqual(errors, []);
      results.push({ width, height, mode, contributors: names.length, imageCount: 4, close: 'passed' });
      await page.close();
    }
    fs.writeFileSync(path.join(out, 'results.json'), JSON.stringify({ head, results }, null, 2));
    console.log('Recognition acceptance passed', results.length, 'profiles');
  } finally { await browser?.close(); await new Promise(resolve => server.close(resolve)); }
})().catch(error => { console.error(error); process.exitCode = 1; });
