'use strict';
// Run against a local production build with Playwright. No accounts, network
// services or seeded preferences. Save only fictional entries in this context.
const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium, webkit } = process.env.GUIDE_BROWSER_PATH ? require('playwright-core') : require('playwright');
const { createMovoServer } = require('../serve-movo.cjs');
const { chapters } = require('../../src/components/guideTimeline.json');

async function walkthrough(page) {
  const coach = page.locator('.live-guide');
  const click = selector => page.locator(selector).first().click();
  const target = async selector => {
    const control = page.locator(selector + '[data-guide-active]');
    await control.waitFor();
    // Measure both rectangles in the same settled frame. Delayed font loading
    // and sheet entrances can otherwise move a button between two reads.
    await page.evaluate(() => document.fonts.ready);
    await page.waitForFunction(() => !document.getAnimations().some(animation =>
      (animation.pending || animation.playState === 'running') &&
      Number.isFinite(animation.effect.getComputedTiming().endTime) && animation.effect.getComputedTiming().endTime < 2200));
    const [panel, box] = await control.evaluate(async node => {
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      return [document.querySelector('.live-guide'), node].map(el => el.getBoundingClientRect().toJSON());
    });
    const { width, height } = page.viewportSize();
    assert.ok(panel.x >= -1 && panel.y >= -1 && panel.x + panel.width <= width + 1 &&
      panel.y + panel.height <= height + 1, 'Guide outside viewport at ' + selector);
    assert.ok(panel.x >= box.x + box.width || box.x >= panel.x + panel.width ||
      panel.y >= box.y + box.height || box.y >= panel.y + panel.height, 'Guide covers ' + selector + ' ' + JSON.stringify({ panel, box }));
    return control;
  };
  const tap = async selector => (await target(selector)).click();
  const next = async selector => { await target(selector); await click('.live-guide-next'); };
  const nav = name => tap('nav [data-nav-target="' + name + '"]');
  await click('.movo-film .film-start');
  await click('.intro-skip');
  await click('.setup-agreement-check input');
  await click('.setup-agreement-accept');
  await click('.plan-offer-sheet .sheet-close');
  await nav('Wallet');
  for (const kind of ['bank', 'card', 'e_wallet', 'rewards']) {
    await tap('.header-add-action');
    await tap('[data-guide-account="' + kind + '"]');
    if (kind === 'rewards') {
      await (await target('[data-guide="provider"]')).locator('select').selectOption({ index: 1 });
      await page.locator('.loyalty-two input').first().fill('75');
      await next('.loyalty-two');
      await tap('.loyalty-actions [type="submit"]');
    } else {
      if (kind === 'card') {
        await (await target('.acct-panel .seg-control')).locator('button').first().click();
        await (await target('.acct-bank-pick')).locator('select').selectOption({ index: 1 });
        await page.locator('#acct-mask').fill('0000');
        await next('.acct-mask');
      } else {
        await target('.acct-institution-search');
        await click('.acct-institution-options button');
        await page.locator('#acct-balance').fill(kind === 'bank' ? '500' : '200');
        await next('#acct-balance');
      }
      await tap('.acct-save');
    }
    await page.locator('.sheet').waitFor({ state: 'detached' });
  }
  await nav('Transactions');
  for (const [kind, amount] of [['expense', '20'], ['income', '80'], ['transfer', '50']]) {
    await tap('.transaction-header-add');
    await tap('[data-guide-type="' + kind + '"]');
    await page.locator('.tx-note input').fill('Synthetic ' + kind);
    await next('.tx-note');
    await target('.tx-accounts');
    await page.locator('#tx-account').selectOption({ index: 1 });
    if (kind === 'transfer') await page.locator('#tx-to-account').selectOption({ index: 1 });
    if (kind === 'expense') await next('.tx-cats');
    for (const digit of amount) await page.locator('.tx-pad button').filter({ hasText: new RegExp('^' + digit + '$') }).click();
    await next('.tx-pad');
    await tap('.tx-save');
    await page.locator('.tx-sheet').waitFor({ state: 'detached' });
  }
  await nav('Menu');
  await tap('.header-settings-action');
  for (const [i, title] of ['iPhone Shortcuts', 'Google Pay on Android'].entries()) {
    await target('[data-guide="automation"]');
    await page.locator('.live-guide-films button').nth(i).click();
    const video = page.locator('.movo-film video');
    await video.evaluate(element => element.pause());
    const chapter = chapters.find(c => c.title === title);
    await page.waitForFunction(start => Math.abs(document.querySelector('.movo-film video').currentTime - start) < 1, chapter.start);
    await page.keyboard.press('Escape');
  }
  await next('[data-guide="automation"]');
  await tap('[data-guide="appearance"]');
  await (await target('.theme-segments')).locator('button').first().click();
  for (const selector of ['.accent-row', '.glass-head', '.scenery-row', '.text-settings input[type="range"]']) await next(selector);
  await nav('Menu');
  await tap('[data-guide="planning"]');
  await next('.fp-hero');
  await next('[data-guide="cloud-plans"]');
  await tap('.fp-plans-limits');
  await tap('[data-guide-budget="plans"]');
  await tap('[data-guide-budget="budgets"]');
  await tap('.planning-limits-sheet .sheet-close');
  await coach.waitFor({ state: 'detached' });
  await click('nav [data-nav-target="Home"]');
  await page.locator('.balance-amount').filter({ hasText: '₱760.00' }).waitFor();
  assert.match(await page.locator('.stat-grid').innerText(), /Income\s*₱80\.00\s*Expenses\s*₱20\.00/);
}

async function run() {
  const server = createMovoServer({ buildDir: path.resolve(process.env.GUIDE_BUILD || 'build') });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = 'http://127.0.0.1:' + server.address().port;
  const engine = process.env.WEBKIT ? webkit : chromium;
  let browser;
  try {
    browser = await engine.launch({ executablePath: process.env.GUIDE_BROWSER_PATH });
    const width = Number(process.env.WIDTH || 390), height = Number(process.env.HEIGHT || 844);
    const page = await browser.newPage({ viewport: { width, height }, isMobile: width < 768,
      hasTouch: width < 768, locale: 'en-PH', reducedMotion: 'reduce', serviceWorkers: 'block' });
    const errors = [], writes = [];
    page.setDefaultTimeout(15000);
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*', route => {
      const req = route.request(), url = new URL(req.url());
      if (req.method() !== 'GET') writes.push(req.method());
      return req.method() === 'GET' && url.origin === origin && !url.pathname.startsWith('/api/') ? route.continue() : route.abort();
    });
    await page.goto(origin);
    await walkthrough(page);
    assert.deepEqual(writes, []);
    assert.deepEqual(errors, []);
    console.log('Passed all ten live topics', engine.name(), width, height);
  } finally {
    await browser?.close();
    server.close();
  }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
