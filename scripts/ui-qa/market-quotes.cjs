'use strict';
// Run after npm run build, with Playwright available. No external requests or signed-in data.
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { LEGAL_ACCEPTANCE_DATE, LEGAL_VERSION } = require('../../src/lib/legalVersion');
const build = path.resolve(__dirname, '../../build');
const output = process.env.MARKET_QA_OUTPUT || '/tmp/movo-market-quotes';
const origin = 'http://127.0.0.1:4195';
const stamp = '2026-11-26T02:01:30Z';
const coin = { id: 'qa-synthetic', name: 'Synthetic Coin', symbol: 'QATEST', rank: 1,
  price: 0.000000012345, change24h: -2.33, marketCap: 456789123456.78, volume24h: 123456.78, updatedAt: stamp };
const company = { symbol: 'QATEST', name: 'Synthetic International Holdings', exchange: 'SYNTHETIC', currency: 'USD' };
const history = [3, 2, 1].map((days, i) => ({
  date: new Date(Date.now() - days * 86400000).toISOString().slice(0, 10), price: [5, 4, 7][i],
}));

const chartHost = 'https://www.tradingview-widget.com';
async function fixture(route) {
  const url = new URL(route.request().url());
  const q = url.searchParams;
  if (url.host === 'open.er-api.com') return route.fulfill({ json: {
    result: 'success', rates: { USD: 1, PHP: 58.7654321, EUR: 0.92 }, time_last_update_unix: Date.parse(stamp) / 1000,
  } });
  if (url.host === 'api.frankfurter.dev') return route.fulfill({ json: history.map(p => ({
    date: p.date, rate: p.price, base: q.get('base'), quote: q.get('quotes'),
  })) });
  if (url.origin !== origin) return route.abort();
  const response = { provider: 'Synthetic', fetchedAt: stamp, points: history, delayed: true };
  if (url.pathname === '/api/crypto') return route.fulfill({ json: { ...response, coins: [coin,
    { ...coin, id: 'long-synthetic', name: 'LongSyntheticCryptocurrencyAsset', symbol: 'QALONGSYMBOL', price: 987654321012.3456, change24h: null, rank: 2 },
  ] } });
  if (url.pathname === '/api/stocks') return route.fulfill({ json: { ...response, results: [company],
    quote: { ...company, symbol: q.get('symbol'), timestamp: '2026-11-25 16:00:00', price: 987654321012.3456, changePercent: 1.02 },
  } });
  const file = path.resolve(build, url.pathname === '/' ? 'index.html' : url.pathname.slice(1));
  if (file.startsWith(build + path.sep) && fs.existsSync(file) && fs.statSync(file).isFile()) return route.fulfill({ path: file });
  return route.fulfill({ status: 404, json: {} });
}

/** Pages and the side menu slide in, also for one frame with reduced motion. Measure where they come to rest. */
const settled = page => page.waitForFunction(() => !document.getAnimations()
  .some(a => a.playState === 'running' && Number.isFinite(a.effect?.getComputedTiming().endTime)));

async function measure(page, step) {
  return page.locator('main').evaluate((main, step) => {
    const issues = new Set();
    const controls = {};
    const fonts = {};
    const rect = el => el.getBoundingClientRect();
    const key = el => el.classList[0] || el.parentElement.classList[0] + ' ' + el.tagName.toLowerCase();
    if (document.documentElement.scrollWidth > innerWidth + 1) issues.add('document overflow');
    for (const el of main.querySelectorAll('button,a,input,select,summary')) {
      const r = rect(el);
      if (!r.width || !r.height) continue;
      const name = key(el);
      controls[name] ??= [r.width, r.height].map(Math.floor);
      if (r.width < 44 || r.height < 44) issues.add(name + ' below 44');
      if (el.closest('.stock-chips')) continue; // This row scrolls sideways on purpose.
      if (r.left < -1 || r.right > innerWidth + 1) issues.add(name + ' outside viewport');
      if (r.top > 150 && r.bottom < innerHeight - 130 && !el.disabled) {
        const target = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
        if (!el.contains(target)) issues.add(name + ' blocked by ' + (target?.className?.baseVal ?? target?.className ?? target?.tagName));
      }
    }
    for (const el of main.querySelectorAll('small,strong,time,input,.crypto-rank,.stock-global-rank,.stock-ranking-note,.fx-kicker,.fx-status,.crypto-watch-change')) {
      if (!rect(el).width) continue;
      const size = Number.parseFloat(getComputedStyle(el).fontSize);
      const name = key(el);
      fonts[name] = size;
      if (size < (el.matches('input') ? 16 : 12)) issues.add(name + ' too small');
    }
    // The glass behind a header's buttons draws its shadow outside them on purpose; only content can be cut off.
    const glass = [...main.querySelectorAll('canvas[data-lg-canvas]')].map(el => [el, el.style.display]);
    glass.forEach(([el]) => { el.style.display = 'none'; });
    for (const el of [main, ...main.querySelectorAll('article,section,header,div,button,span,strong,small,p,time,output,h1,h2')]) {
      // Rows the browser skips (content-visibility) keep their previous width until they come near the screen.
      if (!el.checkVisibility({ contentVisibilityAuto: true }) || el.matches('.stock-chips')) continue;
      if (el.clientWidth && el.scrollWidth > el.clientWidth + 1) issues.add(key(el) + ' clipping');
    }
    glass.forEach(([el, display]) => { el.style.display = display; });
    return { step, view: main.dataset.view, width: innerWidth, height: innerHeight, direction: main.closest('[dir]').dir,
      issues: [...issues], controls, fonts };
  }, step);
}

async function run(browser, theme, records, errors) {
  const rtl = theme === 'dark';
  const context = await browser.newContext({ viewport: { width: 320, height: 690 }, timezoneId: 'Asia/Manila',
    hasTouch: true, isMobile: true, reducedMotion: 'reduce', serviceWorkers: 'block' });
  try {
    await context.route('**/*', fixture);
    await context.addInitScript(prefs => {
      localStorage.setItem('movo.preferences.scope.v1.guest', JSON.stringify({ version: 1, ownerId: null, stickers: [], prefs }));
    }, { theme, language: rtl ? 'ar' : 'en', fontSize: rtl ? 'largest' : 'default', glass: !rtl,
      onboarded: true, tutorialSeen: true, planWelcomeSeen: true, legalAccepted: LEGAL_ACCEPTANCE_DATE, legalAcceptedRevision: LEGAL_VERSION,
      logsSeenAt: Date.now(), cryptoWatchlist: [coin.id], stockWatchlist: [company.symbol], fxPairs: ['USD:PHP', 'EUR:PHP'],
      cryptoHoldings: [{ id: 'position', coinId: coin.id, name: coin.name, symbol: coin.symbol, quantity: 123456.7, averageCost: 1, quote: 'PHP' }],
      cryptoAlerts: [{ id: 'alert', coinId: coin.id, name: coin.name, symbol: coin.symbol, direction: 'above', target: 2, quote: 'PHP', enabled: true }],
    });
    const page = await context.newPage();
    page.setDefaultTimeout(12000);
    page.on('pageerror', e => errors.push(e.message));
    const captures = [];
    const inspect = async (step, capture = false) => {
      await page.evaluate(() => document.fonts.ready);
      await settled(page);
      records.push(await measure(page, theme + '-' + step));
      if (capture) captures.push(await page.screenshot({ animations: 'disabled' }));
    };
    const open = async (icon, ready) => {
      if (await page.locator('.screen-header .back-button').count()) await page.locator('.screen-header .back-button').click();
      const marker = icon === 'teal' ? '.mt-teal svg[width="22"]' : '.mt-' + icon;
      await page.locator('.menu-tile').filter({ has: page.locator(marker) }).last().click(); // the widget gallery tile shares a colour
      await page.locator(ready).first().waitFor();
    };
    const resize = async () => {
      for (const [width, height] of [[390, 844], [820, 1180], [1280, 460], [320, 690]]) {
        await page.setViewportSize({ width, height });
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        await inspect('resize');
      }
    };
    await page.goto(origin, { waitUntil: 'networkidle' });
    await page.locator('[data-nav-target="Menu"]').first().click();

    await open('indigo', '.stock-watch-row .stock-row-price strong');
    await page.locator('.stock-watch-row').getByText(/987/).waitFor();
    await inspect('stocks', true);
    await resize();
    await page.locator('.stock-search input').fill('QA');
    await page.locator('.stock-search-detail').waitFor();
    await inspect('stock-search');
    await page.locator('.stock-search-detail').click();
    await page.locator('.stock-chart').waitFor();
    await inspect('stock-detail', true);
    await page.locator('.stock-ranges button').first().click();
    await page.locator('.stock-back').click();
    assert.equal(await page.locator('.stock-search input').inputValue(), 'QA');

    await open('amber', '.crypto-row');
    await inspect('crypto', true);
    await resize();
    await page.locator('.crypto-sort button').last().click();
    await page.locator('.crypto-search input').fill('QATEST');
    assert.equal(await page.locator('.crypto-row').count(), 1);
    await page.locator('.crypto-row-main').click();
    await page.locator('.crypto-chart').waitFor();
    await inspect('crypto-detail', true);
    await page.locator('.crypto-ranges button').first().click();
    await page.locator('.crypto-back').click();
    assert.equal(await page.locator('.crypto-search input').inputValue(), 'QATEST');
    await page.locator('.crypto-view-switch button').last().click();
    await page.locator('.crypto-holding-actions button').first().click();
    await inspect('holding');
    await page.locator('.crypto-holding-form-head button').click();

    await open('teal', '.fx-history-chart');
    await inspect('exchange', true);
    await resize();
    await page.locator('.fx-search input').fill('EUR');
    assert.equal(await page.locator('.fx-pair-main').count(), 1);
    await page.locator('.fx-pair-main').click();
    await page.locator('.fx-swap').click();
    await page.locator('.fx-history-ranges button').last().click();
    await page.locator('.fx-history-chart').waitFor();
    assert.equal(await page.locator('.fx-currency-selectors select').last().inputValue(), 'EUR');
    await page.locator('.fx-amounts input').fill('123456789123.45');
    await inspect('exchange-swap', true);

    // Contact sheet of untouched browser captures, all at the same CSS pixel scale.
    const sheet = await context.newPage();
    await sheet.setViewportSize({ width: 960, height: 1380 });
    await sheet.setContent('<style>body{margin:0;display:grid;grid-template-columns:repeat(3,320px)}</style>' +
      captures.map(data => '<img src="data:image/png;base64,' + data.toString('base64') + '">').join(''));
    await sheet.screenshot({ path: path.join(output, theme + '.png') });
  } finally { await context.close(); }
}

// The website without a price feed of its own: TradingView's frame is replaced by a blank page, so this never leaves the computer.
async function runCharts(browser, theme, records, errors) {
  const rtl = theme === 'dark';
  const context = await browser.newContext({ viewport: { width: 320, height: 690 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce', serviceWorkers: 'block' });
  try {
    await context.route('**/*', fixture);
    await context.route(origin + '/api/stocks?**', route => route.fulfill({ status: 503, json: { error: 'stocks_provider_not_configured' } }));
    await context.route(chartHost + '/**', route => route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>stub</title>' }));
    await context.addInitScript(prefs => {
      if (window.top !== window) return;
      localStorage.setItem('movo.preferences.scope.v1.guest', JSON.stringify({ version: 1, ownerId: null, stickers: [], prefs }));
    }, { theme, language: rtl ? 'ar' : 'en', fontSize: rtl ? 'largest' : 'default', onboarded: true, tutorialSeen: true, planWelcomeSeen: true,
      legalAccepted: LEGAL_ACCEPTANCE_DATE, legalAcceptedRevision: LEGAL_VERSION, logsSeenAt: Date.now(), stockWatchlist: ['AAPL', 'BRK-B', '005930.KS', 'SPCX', 'MSFT'] });
    const page = await context.newPage();
    page.setDefaultTimeout(12000);
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(origin, { waitUntil: 'networkidle' });
    await page.locator('[data-nav-target="Menu"]').first().click();
    await page.locator('.menu-tile').filter({ has: page.locator('.mt-indigo') }).last().click();
    const sizes = async step => {
      for (const [width, height] of [[390, 844], [1280, 800], [320, 690]]) {
        await page.setViewportSize({ width, height });
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        await settled(page);
        records.push(await measure(page, theme + '-' + step));
      }
    };
    await page.locator('.stock-frame.is-ready').waitFor();
    assert.equal(await page.locator('iframe').count(), 1);
    await sizes('stock-list');
    const steps = await page.evaluate(() => window.history.length);
    await page.locator('[data-open="watch-MSFT"]').click();
    await page.locator('.stock-detail .stock-frame.is-ready').waitFor();
    assert.equal(await page.locator('iframe').count(), 1);
    await sizes('stock-chart');
    assert.equal(await page.evaluate(() => window.history.length), steps, 'A chart must not add a Back step');
    await page.locator('.stock-back').click();
    await page.locator('[data-open="watch-SPCX"]').click();
    assert.equal(await page.locator('iframe').count(), 0);
    await sizes('stock-private');
  } finally { await context.close(); }
}

(async () => {
  fs.mkdirSync(output, { recursive: true });
  assert.ok(fs.existsSync(path.join(build, 'index.html')), 'Build MOVO before running the market audit');
  const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH, headless: true });
  const records = [], errors = [];
  try {
    for (const theme of ['light', 'dark']) {
      await run(browser, theme, records, errors);
      await runCharts(browser, theme, records, errors);
    }
  } finally {
    fs.writeFileSync(path.join(output, 'geometry.json'), JSON.stringify({ records, errors }, null, 2));
    await browser.close();
  }
  assert.deepEqual(errors, []);
  assert.deepEqual([...new Set(records.flatMap(r => r.issues))], []);
  console.log(records.length + ' market geometry and interaction checks passed.');
})().catch(error => { console.error(error); process.exitCode = 1; });
