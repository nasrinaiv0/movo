'use strict';
// Pill glide and toggle squash. Run after npm run build, with Playwright available. No external requests or signed-in data.
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { LEGAL_ACCEPTANCE_DATE, LEGAL_VERSION } = require('../../src/lib/legalVersion');
const build = path.resolve(__dirname, '../../build');
const output = process.env.CHOICE_QA_OUTPUT || '/tmp/movo-choice-motion';
const origin = 'http://127.0.0.1:4196';
const STEPS = [0, 0.15, 0.35, 0.65, 1];
const cash = '10000000-0000-4000-8000-000000000093';

async function files(route) {
  const url = new URL(route.request().url());
  if (url.origin !== origin) return route.abort();
  const file = path.resolve(build, url.pathname === '/' ? 'index.html' : url.pathname.slice(1));
  if (file.startsWith(build + path.sep) && fs.existsSync(file) && fs.statSync(file).isFile()) return route.fulfill({ path: file });
  return route.fulfill({ status: 404, json: {} });
}

const frame = page => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
const settled = async page => { await frame(page); await page.waitForFunction(() => !document.getAnimations()
  .some(a => a.playState === 'running' && Number.isFinite(a.effect?.getComputedTiming().endTime))); };

/** Chooses `index` in the row, then holds the glide at each step and measures the visible pill. */
async function glide(page, name, selector, index, shots) {
  const row = page.locator(selector).first();
  await row.scrollIntoViewIfNeeded();
  await settled(page);
  await row.locator(':scope > button').nth(index).evaluate(button => button.click());
  const found = await row.evaluate(node => {
    window.__glide = document.getAnimations().filter(a => node !== a.effect?.target && node.contains(a.effect?.target));
    window.__glide.forEach(a => a.pause());
    return !!node.querySelector(':scope > .pill-glide');
  });
  assert(found, `${name}: no pill`);
  const seen = [];
  for (const step of STEPS) {
    seen.push(await row.evaluate((node, step) => {
      window.__glide.forEach(a => { const { duration } = a.effect.getComputedTiming(); a.currentTime = Math.min(440 * step, duration); });
      const pill = node.querySelector(':scope > .pill-glide').getBoundingClientRect();
      const [top, right, , left] = getComputedStyle(node.querySelector(':scope > .pill-glide')).clipPath.match(/inset\((.*?)( round|\))/)[1].split(' ').map(parseFloat)
        .reduce((all, v, i, src) => (src.length === 2 ? [src[0], src[1], src[0], src[1]] : src.length === 3 ? [src[0], src[1], src[2], src[1]] : src.length === 1 ? [v, v, v, v] : src), []);
      const box = node.getBoundingClientRect();
      const chosen = node.querySelector(':scope > :is(.selected, .active, [aria-pressed="true"], [aria-selected="true"])');
      const target = chosen.getBoundingClientRect();
      return { left: pill.left + left - box.left, right: pill.right - right - box.left, top: pill.top + top - box.top, row: box.width,
        target: [target.left - box.left, target.right - box.left], over: document.documentElement.scrollWidth - innerWidth };
    }, step));
    await frame(page);
    shots.push({ name, step, image: await row.screenshot({ animations: 'allow' }) });
  }
  for (const s of seen) {
    assert(s.left >= -0.6 && s.right <= s.row + 0.6, `${name}: the pill left its row (${JSON.stringify(s)})`);
    assert(s.over <= 1, `${name}: the page became wider`);
  }
  const last = seen[seen.length - 1];
  assert(Math.abs(last.left - last.target[0]) < 0.8 && Math.abs(last.right - last.target[1]) < 0.8, `${name}: the pill missed its place (${JSON.stringify(last)})`);
  await row.evaluate(() => window.__glide.forEach(a => a.finish()));
  await frame(page);
  await clean(row, name);
}

/** Nothing of a glide may stay behind. */
async function clean(row, name) {
  assert.deepEqual(await row.evaluate(node => ({
    pill: node.querySelectorAll('.pill-glide, .pill-rest').length, mark: node.hasAttribute('data-pill-glide'),
    styles: [...node.children].map(child => child.getAttribute('style') || '').join(''),
  })), { pill: 0, mark: false, styles: '' }, `${name}: something was left behind`);
}

/** Two quick taps: the second glide starts where the first pill was. */
async function interrupt(page, name, selector, second) {
  const row = page.locator(selector).first();
  await settled(page);
  const jump = await row.evaluate(async (node, second) => {
    const buttons = node.querySelectorAll(':scope > button');
    const pill = () => { const el = node.querySelector(':scope > .pill-glide'); const at = el.getBoundingClientRect();
      const insets = getComputedStyle(el).clipPath.match(/inset\((.*?)( round|\))/)[1].split(' ').map(parseFloat);
      return at.left + (insets[3] ?? insets[1] ?? insets[0]); };
    const wait = () => new Promise(done => setTimeout(done, 0));
    buttons[0].click(); await wait();
    node.querySelector(':scope > .pill-glide').getAnimations()[0].currentTime = 120;
    const before = pill();
    buttons[second].click(); await wait();
    node.querySelector(':scope > .pill-glide').getAnimations()[0].currentTime = 0;
    return Math.abs(pill() - before);
  }, second);
  assert(jump < 1.5, `${name}: the pill jumped ${jump}px on a second tap`);
  await settled(page);
  await frame(page);
  await clean(row, name + ' twice');
}

async function squash(page, name, shots) {
  // The browser refuses the first switch, push alerts: a change that does not happen must not move the knob.
  const refused = page.locator('main button.toggle:enabled').first();
  await refused.evaluate(button => button.click());
  await frame(page);
  assert.equal(await refused.evaluate(button => document.getAnimations().filter(a => button.contains(a.effect?.target)).length), 0, `${name}: a refused change moved`);
  const toggle = page.locator('main button.toggle:enabled').nth(1);
  await toggle.scrollIntoViewIfNeeded();
  await settled(page);
  await toggle.evaluate(button => button.click());
  const kinds = await toggle.evaluate(button => {
    window.__squash = document.getAnimations().filter(a => button.contains(a.effect?.target) && a.effect.pseudoElement === '::after');
    window.__squash.forEach(a => a.pause());
    return window.__squash.map(a => a.transitionProperty || 'squash').sort();
  });
  assert(kinds.includes('squash') && kinds.includes('translate'), `${name}: the knob did not squash (${kinds})`);
  for (const step of STEPS) {
    const knob = await toggle.evaluate((button, step) => {
      window.__squash.forEach(a => { a.currentTime = Math.min(340 * step, a.effect.getComputedTiming().duration - 0.01); });
      const style = getComputedStyle(button.querySelector('.toggle-track'), '::after');
      const [x, y = x] = style.scale.split(' ').map(Number);
      return { x, y, at: parseFloat(style.translate) || 0, start: 3 + 18 };
    }, step);
    const centre = knob.start + Math.abs(knob.at);
    assert(centre - 18 * knob.x >= -0.1 && centre + 18 * knob.x <= 64.1, `${name}: the knob left its track (${JSON.stringify(knob)})`);
    assert(knob.x >= 0.999 && knob.y <= 1.001, `${name}: the knob bounced (${JSON.stringify(knob)})`);
    await frame(page);
    shots.push({ name, step, image: await toggle.screenshot({ animations: 'allow' }) });
  }
  await toggle.evaluate(() => window.__squash.forEach(a => a.finish()));
}

async function run(browser, { theme, language, fontSize, width, reduced }) {
  const label = [theme, language, width, reduced ? 'still' : ''].filter(Boolean).join('-');
  const errors = [];
  const shots = [];
  const context = await browser.newContext({ viewport: { width, height: 860 }, deviceScaleFactor: 2, timezoneId: 'Asia/Manila',
    hasTouch: true, isMobile: true, reducedMotion: reduced ? 'reduce' : 'no-preference', serviceWorkers: 'block' });
  try {
    await context.route('**/*', files);
    await context.addInitScript(({ prefs, cash }) => {
      localStorage.setItem('movo.preferences.scope.v1.guest', JSON.stringify({ version: 1, ownerId: null, stickers: [], prefs }));
      localStorage.setItem('movo.local.accounts.v1', JSON.stringify([{ id: cash, name: 'Everyday cash', account_type: 'cash', opening_balance: 1000, balance: 1000, currency: 'PHP' }]));
      localStorage.setItem('movo.local.transactions.v1', JSON.stringify([['Market', 'expense', 250], ['Pay', 'income', 900]].map(([merchant, type, amount], i) => ({
        id: `20000000-0000-4000-8000-00000000009${i}`, merchant, category: 'Other', amount, transaction_type: type, account_id: cash,
        occurred_at: new Date(Date.now() - 3600000 * (i + 1)).toISOString(), source: 'Manual', currency: 'PHP' }))));
    }, { cash, prefs: { theme, language, fontSize, onboarded: true, tutorialSeen: true, planWelcomeSeen: true, logsSeenAt: Date.now() - 86400000,
      legalAccepted: LEGAL_ACCEPTANCE_DATE, legalAcceptedRevision: LEGAL_VERSION, gettingStartedHidden: true } });
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(origin);
    await page.locator('#movo-splash').waitFor({ state: 'detached' });

    await page.locator('.rl-filters').waitFor();
    if (!reduced) await glide(page, 'chips', '.rl-filters', 1, shots);
    await page.locator('.recent-logs-sheet .primary-button').click();
    await page.locator('.rl-filters').waitFor({ state: 'detached' });
    if (reduced) {
      const row = page.locator('.flow-ranges').first();
      await row.locator('button').nth(2).click();
      assert.equal(await row.locator('.pill-glide').count(), 0, 'reduced motion must not glide');
      return { label, shots, errors };
    }
    await glide(page, 'flow', '.flow-ranges', 3, shots);
    await interrupt(page, 'flow', '.flow-ranges', 2); // the fifth range belongs to a paid plan
    await page.locator('.bottom-nav .nav-center').click();
    await page.locator('.quick-add-option').first().click();
    await page.locator('.tx-seg').waitFor();
    await glide(page, 'type', '.tx-seg', 2, shots);
    await page.keyboard.press('Escape');
    await page.locator('.tx-seg').waitFor({ state: 'detached' });
    await page.locator('[data-nav-target="Menu"]').first().click();
    const open = marker => page.locator('.menu-tile').filter({ has: page.locator(marker) }).first().click();
    await open('.mt-purple');
    await page.locator('.seg-control').first().waitFor();
    await glide(page, 'renewals', '.seg-control', 2, shots);
    await page.locator('.screen-header .back-button').click();
    await open('.mt-indigo');
    await page.locator('.wg-tabs').first().waitFor();
    await glide(page, 'widgets', '.wg-tabs', 2, shots);
    await page.keyboard.press('Escape');
    await page.locator('.wg-tabs').first().waitFor({ state: 'detached' });
    await open('.mt-teal svg[width="26"]');
    await page.locator('.sheet .seg-control').waitFor();
    await glide(page, 'limits', '.sheet .seg-control', 1, shots);
    await page.keyboard.press('Escape');
    await page.locator('.sheet .seg-control').waitFor({ state: 'detached' });
    await page.locator('.screen-header button[aria-label]').last().click();
    await page.locator('main button.toggle:enabled').first().waitFor();
    await squash(page, 'switch', shots);
    return { label, shots, errors };
  } catch (error) {
    await context.pages()[0]?.screenshot({ path: path.join(output, `${label}-failed.png`) });
    throw error;
  } finally { await context.close(); }
}

(async () => {
  fs.mkdirSync(output, { recursive: true });
  const browser = await chromium.launch();
  try {
    // One at a time: each page prepares its own glass, and without a graphics chip four at once hold up every frame.
    const results = [];
    for (const options of [
      { theme: 'light', language: 'en', fontSize: 'default', width: 390 },
      { theme: 'dark', language: 'ar', fontSize: 'default', width: 390 },
      { theme: 'light', language: 'en', fontSize: 'largest', width: 320 },
      { theme: 'light', language: 'en', fontSize: 'default', width: 390, reduced: true },
    ]) results.push(await run(browser, options));
    for (const { label, shots, errors } of results) {
      assert.deepEqual(errors, [], label);
      for (const shot of shots) fs.writeFileSync(path.join(output, `${label}-${shot.name}-${String(Math.round(shot.step * 100)).padStart(3, '0')}.png`), shot.image);
      console.log(`${label}: ${shots.length} frames held, nothing left behind`);
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
