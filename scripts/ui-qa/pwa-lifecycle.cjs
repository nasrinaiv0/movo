const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { chromium } = require('playwright');
const { createMovoServer } = require('../serve-movo.cjs');

const root = path.join(__dirname, '../..');
const build = path.join(root, 'build');
const artifacts = process.env.MOVO_PWA_ARTIFACTS || path.join(os.tmpdir(), 'movo-pwa-qa');
const base = 'http://127.0.0.1:' + (process.env.MOVO_PWA_PORT || 3033);
const owner = 'a1d4d2cd-3456-4234-a456-123457abcdef';
const shell = fs.readFileSync(path.join(build, 'index.html'));
const originalWorker = fs.readFileSync(path.join(build, 'sw.js'));
const extractRevision = source => source.toString().match(/^const REVISION = "([0-9a-f]+)"/m)[1];
const oldRevision = extractRevision(originalWorker);
const setup = {
  theme: 'light', onboarded: true, tutorialSeen: true, planWelcomeSeen: true, gettingStartedHidden: true,
  legalAccepted: '2026-12-07', legalAcceptedRevision: '2026-12-07-r1', language: 'en', cloudSyncEnabled: false,
};
const christmasConfig = { rows: [
  { key: 'seasonal_theme', value: { mode: 'theme', theme: 'christmas', holidays: ['christmas'], christmasBonnets: true } },
  { key: 'loading_screen', value: { enabled: true, holiday: true, palette: 'system' } },
] };
const workerRegistration = () => navigator.serviceWorker.getRegistration('/');
const prefix = 'movo.finance.sealed.v1:';
const workspaceKey = 'movo.offline.workspace.v2.' + owner;
const treasury = { id: 'a3d4d2cd-3456-4234-a456-123457abcdef', name: 'PWA Test Cash', account_type: 'cash',
  balance: 120.50, currency: 'PHP', created_at: '2026-12-08T08:00:00Z' };
const transaction = { id: 'b1d4d2cd-3456-4234-a456-123457abcdef', merchant: 'PWA Saved Groceries', amount: 20.25,
  transaction_type: 'expense', category: 'food:groceries', account_id: treasury.id, occurred_at: '2026-12-08T08:00:00Z',
  source: 'Manual' };

async function browserFixture(browser, width = 390) {
  const context = await browser.newContext({ viewport: { width, height: 844 }, reducedMotion: 'reduce' });
  await context.route('**/*', route => route.request().url().startsWith(base + '/') ? route.continue() : route.abort());
  await context.addInitScript(({ setup, owner, treasury, transaction, workspaceKey, christmasConfig }) => {
    if (!window.Notification) throw Error('Browser notification API unavailable in fixture.');
    window.pwaPermissionRequests = 0;
    Notification.requestPermission = async () => { window.pwaPermissionRequests += 1; return 'denied'; };
    Object.defineProperty(Notification, 'permission', { get: () => 'denied' });
    window.pwaDocumentId = crypto.randomUUID();
    if (localStorage.getItem('pwa-fictional-fixture')) return;
    localStorage.setItem('pwa-fictional-fixture', '1');
    localStorage.setItem('movo.appConfig.v1', JSON.stringify(christmasConfig));
    localStorage.setItem('movo.preferences.scope.v1.guest', JSON.stringify({ version: 1, ownerId: null, prefs: setup, stickers: [] }));
    localStorage.setItem('movo.local.accounts.v1', JSON.stringify([treasury]));
    localStorage.setItem('movo.local.transactions.v1', JSON.stringify([transaction]));
    localStorage.setItem(workspaceKey, JSON.stringify({ version: 2, owner, baseline: {}, working: { transactions: [transaction] }, dirty: true, requiresManualSync: true }));
  }, { setup, owner, treasury, transaction, workspaceKey, christmasConfig });
  return context;
}

async function verifyChristmasStartup(browser, snapshot) {
  const day = Object.keys(JSON.parse(snapshot).days)[0];
  for (const [height, variant] of [[760, 'standard'], [844, 'tall']]) {
    const context = await browser.newContext({
      viewport: { width: 390, height }, reducedMotion: 'reduce', timezoneId: 'UTC', serviceWorkers: 'block',
    });
    try {
      await context.route('**/*', route => route.request().url().startsWith(base + '/') ? route.continue() : route.abort());
      const page = await context.newPage();
      await page.clock.setFixedTime(new Date(`${day}T12:00:00Z`));
      await page.addInitScript(value => localStorage.setItem('movo.splash.v1', value), snapshot);
      // Hold the app bundle so the screenshot captures the real first paint.
      await page.route('**/static/js/main.*.js', route => route.abort());
      const filename = variant === 'tall' ? 'movo-christmas-full-tall.webp' : 'movo-christmas-full.webp';
      const artwork = page.waitForResponse(response => response.url() === `${base}/${filename}`);
      await page.goto(base + '/');
      const splash = page.locator('#movo-splash[data-season="christmas"]');
      await splash.waitFor();
      assert.deepEqual(await splash.boundingBox(), { x: 0, y: 0, width: 390, height });
      const response = await artwork;
      assert.equal(response.status(), 200);
      assert.match(response.headers()['content-type'], /^image\/webp\b/);
      await splash.evaluate(async (element, src) => {
        const image = new Image();
        image.src = `/${src}`;
        await image.decode();
        if (!getComputedStyle(element, '::after').backgroundImage.includes(src)) throw Error('Incorrect splash artwork');
      }, filename);
      const shot = await page.screenshot({ path: path.join(artifacts, `christmas-loading-${variant}.png`) });
      // The old dots were pixels inside both approved WebPs, separate from the DOM indicator.
      const peak = await page.evaluate(async ({ png, y }) => {
        const bytes = Uint8Array.from(atob(png), c => c.charCodeAt(0));
        const image = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
        const canvas = document.createElement('canvas');
        canvas.width = 40;
        canvas.height = 10;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(image, 175, y - 5, 40, 10, 0, 0, 40, 10);
        return Math.max(...ctx.getImageData(0, 0, 40, 10).data.filter((_, i) => i % 4 === 1));
      }, { png: shot.toString('base64'), y: Math.round(height * (variant === 'tall' ? .610 : .525)) });
      assert.ok(peak < 60, 'Old loading dots are visible in ' + variant + ' Christmas artwork');
    } finally {
      await context.close();
    }
  }
}

async function run() {
  let appStatus = 200;
  let privateWrites = 0;
  let useBaseline = false;
  const mainServer = createMovoServer({ loadHandler: () => (req, res) => {
    if (req.method !== 'GET') privateWrites += 1;
    return res.status(403).json({ error: 'fictional-denial' });
  } });
  const baselineServer = process.env.MOVO_PWA_BASELINE_BUILD ?
    createMovoServer({ buildDir: process.env.MOVO_PWA_BASELINE_BUILD, loadHandler: () => (_req, res) => res.status(403).end() }) : null;
  const server = http.createServer((req, res) => {
    if (useBaseline && baselineServer) return baselineServer.emit('request', req, res);
    if (req.url === '/' && appStatus !== 200) {
      res.writeHead(appStatus, { 'Content-Type': 'text/plain' });
      return res.end('fictional host response');
    }
    mainServer.emit('request', req, res);
  });

  fs.mkdirSync(artifacts, { recursive: true });
  await new Promise((resolve, reject) => server.listen(new URL(base).port, '127.0.0.1', resolve).once('error', reject));
  let browser;
  try {
    browser = await chromium.launch({
      executablePath: process.env.MOVO_PWA_CHROMIUM || undefined,
      args: ['--no-sandbox', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1', '--no-proxy-server'],
    });
    if (baselineServer) {
      useBaseline = true;
      const baseline = await browserFixture(browser);
      const page = await baseline.newPage();
      await page.goto(base + '/');
      await page.locator('main[data-view="Home"]').waitFor();
      assert.equal(await page.evaluate(workerRegistration), undefined);
      await baseline.setOffline(true);
      await assert.rejects(page.reload(), /ERR_INTERNET_DISCONNECTED/);
      await page.screenshot({ path: path.join(artifacts, 'baseline-offline-failure.png') });
      await baseline.close();
      useBaseline = false;
      console.log('PASS baseline: denied notifications leave no registration and offline reload fails');
    }

    const ownerContext = await browserFixture(browser);
    const ownerPage = await ownerContext.newPage();
    await ownerPage.goto(base + '/owner');
    await ownerPage.getByText('Loading protected owner access…').waitFor({ state: 'hidden' });
    assert.equal(await ownerPage.evaluate(workerRegistration), undefined);
    await ownerContext.close();
    const context = await browserFixture(browser);
    const page = await context.newPage();
    await page.goto(base + '/');
    await page.locator('main[data-view="Home"]').waitFor();
    await page.locator('.home-header .aries-mascot').waitFor();
    const header = page.locator('.home-header');
    assert.equal(await header.locator('.aries-mascot [data-christmas-bonnet]').count(), 1);
    assert.equal(await header.locator('[data-mascot-costume]').count(), 1);
    assert.equal(await header.locator('.home-glimmer, .season-decor').count(), 0);
    await page.waitForFunction(() => Object.values(JSON.parse(localStorage.getItem('movo.splash.v1') || '{}').days || {}).includes('christmas'));
    await verifyChristmasStartup(browser, await page.evaluate(() => localStorage.getItem('movo.splash.v1')));
    await page.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated');
    assert.equal(await page.getByText('A MOVO update is ready.').count(), 0);
    const cached = await page.evaluate(async name => (await (await caches.open(name)).keys()).map(request => request.url), 'movo-web-shell-' + oldRevision);
    assert.ok(cached.some(url => url.endsWith('/splash.js')));
    for (const name of ['air.css', 'winter-small.webp', 'spring-small.webp', 'summer-small.webp', 'autumn-small.webp', 'leaves.svg']) {
      assert.ok(cached.some(url => url.endsWith('/seasons/' + name)), name);
    }
    assert.ok(!cached.some(url => /movo-owner|\/api\/|\?/.test(url)));
    assert.equal(await page.evaluate(async () => (await fetch('/api/purchases/entitlements')).status), 403);
    await page.evaluate(async () => {
      await caches.open('other-app');
      await caches.open('movo-shell-' + 'b'.repeat(16));
      await caches.open('movo-shell-device-backup');
    });
    const before = await page.evaluate(key => {
      const data = localStorage.getItem(key);
      return { data, sealed: JSON.parse(data)?.__movo_finance_sealed_v1 };
    }, prefix + workspaceKey);
    assert.equal(before.sealed, 1);
    const documentId = await page.evaluate(() => window.pwaDocumentId);
    assert.equal(await page.evaluate(() => Notification.permission), 'denied');
    assert.equal(await page.evaluate(() => window.pwaPermissionRequests), 0);

    await context.setOffline(true);
    await page.reload();
    await page.locator('main[data-view="Home"]').waitFor();
    await page.getByRole('button', { name: 'Wallet', exact: true }).click();
    await page.getByText('PWA Test Cash', { exact: true }).first().waitFor();
    await page.screenshot({ path: path.join(artifacts, 'offline-wallet-390.png') });
    await context.setOffline(false);
    await page.getByRole('button', { name: 'Home', exact: true }).click();
    assert.notEqual(await page.evaluate(() => window.pwaDocumentId), documentId);
    const beforeUpdate = await page.evaluate(() => window.pwaDocumentId);
    for (const status of [402, 429, 503]) {
      appStatus = status;
      const host = await context.request.get(base + '/');
      assert.equal(host.status(), status);
      const recovered = await page.goto(base + '/');
      assert.equal(recovered.status(), 200);
      assert.equal(recovered.fromServiceWorker(), true);
      await page.locator('main[data-view="Home"]').waitFor();
    }
    appStatus = 403;
    const denied = await page.goto(base + '/');
    assert.equal(denied.status(), 403);
    assert.equal(await page.textContent('body'), 'fictional host response');
    appStatus = 200;
    await page.goto(base + '/');
    const beforeWaiting = await page.evaluate(() => window.pwaDocumentId);

    const draft = await context.newPage();
    await draft.goto(base + '/');
    await draft.getByRole('button', { name: 'Transactions', exact: true }).click();
    await draft.locator('.header-add-action').click();
    await draft.getByPlaceholder('What was it for?').fill('PWA unsaved transaction');
    const draftId = await draft.evaluate(() => window.pwaDocumentId);
    fs.writeFileSync(path.join(build, 'index.html'), Buffer.concat([shell, Buffer.from('\n<!-- isolated PWA revision two -->')]));
    execFileSync(process.execPath, [path.join(root, 'scripts/build-offline-worker.cjs')]);
    const nextRevision = extractRevision(fs.readFileSync(path.join(build, 'sw.js')));
    assert.notEqual(nextRevision, oldRevision);
    await page.evaluate(async () => { await (await navigator.serviceWorker.getRegistration('/')).update(); });
    const notice = page.getByRole('dialog', { name: 'A MOVO update is ready.' });
    const refresh = notice.getByRole('button', { name: 'Refresh MOVO' });
    await notice.waitFor();
    await notice.locator('svg.aries-mascot[data-state="happy"]').waitFor();
    await notice.locator('.aries-mascot [data-christmas-bonnet]').waitFor();
    assert.equal(await page.evaluate(() => window.pwaDocumentId), beforeWaiting);
    assert.notEqual(beforeWaiting, beforeUpdate);
    assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Not now');
    assert.equal(await notice.evaluate(el => getComputedStyle(el, '::backdrop').backdropFilter), 'blur(8px)');
    for (const [width, height] of [[390, 844], [320, 760], [1280, 900]]) {
      await page.setViewportSize({ width, height });
      const box = await notice.boundingBox();
      assert.ok(Math.abs(box.x + box.width / 2 - width / 2) <= 1, 'notice is centered horizontally');
      assert.ok(Math.abs(box.y + box.height / 2 - height / 2) <= 1, 'notice is centered vertically');
      assert.ok(box.x >= 16 && box.x + box.width <= width - 16, 'notice fits with mobile gutters');
      await page.screenshot({ path: path.join(artifacts, `update-ready-${width}.png`) });
    }
    await page.keyboard.press('Escape');
    await notice.waitFor({ state: 'hidden' });
    assert.equal(await page.evaluate(() => window.pwaDocumentId), beforeWaiting);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole('button', { name: 'Transactions', exact: true }).click();
    await page.locator('.header-add-action').click();
    await page.getByPlaceholder('What was it for?').fill('PWA tab-local draft');
    assert.equal(await page.getByRole('button', { name: 'Refresh MOVO' }).count(), 0);
    assert.equal(await page.evaluate(() => window.pwaDocumentId), beforeWaiting);
    await page.getByRole('dialog').getByRole('button', { name: /^Close / }).click();
    await page.getByRole('button', { name: 'Home', exact: true }).click();
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.getByRole('button', { name: 'Theme', exact: true }).click();
    await page.getByRole('radio', { name: 'Dark', exact: true }).click();
    await page.getByRole('button', { name: 'Back', exact: true }).click();
    const settingsUpdate = page.getByRole('button', { name: 'A MOVO update is ready.', exact: true });
    await settingsUpdate.click();
    await notice.waitFor();
    await page.screenshot({ path: path.join(artifacts, 'update-ready-dark.png') });
    await notice.getByRole('button', { name: 'Not now' }).click();
    await notice.waitFor({ state: 'hidden' });
    assert.equal(await settingsUpdate.evaluate(el => el === document.activeElement), true);
    await settingsUpdate.click();
    await refresh.click();
    await page.getByText('Save your work and close other MOVO tabs, then try again.').waitFor();
    assert.equal(await page.evaluate(() => window.pwaDocumentId), beforeWaiting);
    assert.equal(await draft.evaluate(() => window.pwaDocumentId), draftId);
    assert.equal(await draft.getByPlaceholder('What was it for?').inputValue(), 'PWA unsaved transaction');
    await page.screenshot({ path: path.join(artifacts, 'update-blocked-390.png') });

    await draft.close();
    await refresh.click();
    await page.waitForFunction(id => window.pwaDocumentId !== id, beforeWaiting);
    await page.locator('main[data-view="Home"]').waitFor();
    assert.equal(await page.getByText('A MOVO update is ready.').count(), 0);
    const after = await page.evaluate(key => localStorage.getItem(key), prefix + workspaceKey);
    assert.equal(after, before.data);
    // Warm the full artwork deterministically even if a browser reused the decoded background.
    const artwork = 'movo-web-art-' + nextRevision;
    const paths = await page.evaluate(async name => {
      await fetch('/seasons/winter.webp');
      return (await (await caches.open(name)).keys()).map(request => request.url);
    }, artwork);
    assert.ok(paths.includes(base + '/seasons/winter.webp'));
    assert.ok(!paths.some(url => /movo-owner|\/api\/|\?/.test(url)));
    assert.deepEqual((await page.evaluate(() => caches.keys())).sort(), [
      'movo-shell-device-backup', artwork, 'movo-web-shell-' + nextRevision, 'other-app',
    ].sort());
    assert.equal(privateWrites, 0);
    await context.setOffline(true);
    assert.equal(await page.evaluate(async () => (await fetch('/seasons/winter.webp')).headers.get('content-type')), 'image/webp');
    await page.reload();
    await page.getByRole('button', { name: 'Wallet', exact: true }).click();
    await page.getByText('PWA Test Cash', { exact: true }).first().waitFor();
    await context.close();
    console.log('PASS customer: both Christmas loading layouts, classic Aries bonnet without extra Home effects, festive update mascot, centered blurred dialog, offline wallet, guarded refresh, focus restoration, cross-tab draft and sealed pending sync preservation');
  } finally {
    await browser?.close();
    fs.writeFileSync(path.join(build, 'index.html'), shell);
    fs.writeFileSync(path.join(build, 'sw.js'), originalWorker);
    await new Promise(resolve => server.close(resolve));
  }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
