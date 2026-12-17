'use strict';
// Run against a local production build served at QA_URL. Only synthetic guest
// records and on-device answers are used. No hosted service or AI request.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { LEGAL_ACCEPTANCE_DATE, LEGAL_VERSION } = require('../../src/lib/legalVersion.js');

const base = new URL(process.env.QA_URL || 'http://127.0.0.1:4195');
assert.ok(['127.0.0.1', 'localhost'].includes(base.hostname));
const output = process.env.QA_OUTPUT || '/tmp/movo-chat-reading';
const results = [], failures = [];
const frame = page => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))));

async function profile(browser, theme, language) {
  const rtl = language === 'ar';
  const labels = rtl ? require('../../src/i18n/locales/ar.json') : {};
  const page = await browser.newPage({
    viewport: { width: rtl ? 320 : 390, height: rtl ? 690 : 844 },
    hasTouch: true, isMobile: true, colorScheme: theme, reducedMotion: 'reduce', serviceWorkers: 'block',
  });
  const check = (ok, name) => { if (!ok) failures.push([theme, language, name]); };
  page.setDefaultTimeout(8000);
  page.on('pageerror', error => failures.push([theme, error.message]));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    check(!url.pathname.includes('/api/nasrinai/'), 'guest answer sent a network request');
    return url.origin === base.origin ? route.continue() : route.abort();
  });
  await page.addInitScript(prefs => {
    localStorage.setItem('movo.preferences.scope.v1.guest', JSON.stringify({
      version: 1, ownerId: null, stickers: [], prefs: { ...prefs, logsSeenAt: Date.now() },
    }));
    localStorage.setItem('movo.local.accounts.v1', JSON.stringify([{
      id: '10000000-0000-4000-8000-000000000093', name: 'Weekend cash',
      account_type: 'cash', opening_balance: 1250, currency: 'PHP',
    }]));
  }, {
    theme, language, fontSize: rtl ? 'largest' : 'default', glass: !rtl,
    onboarded: true, tutorialSeen: true, planWelcomeSeen: true,
    legalAccepted: LEGAL_ACCEPTANCE_DATE, legalAcceptedRevision: LEGAL_VERSION,
  });
  try {
    await page.goto(base.href, { waitUntil: 'networkidle' });
    await page.locator('.bottom-nav [data-nav-target="NasrinAI"]').click();
    if (await page.locator('.quick-add-sheet').isVisible()) await page.locator('.quick-add-option').last().click();
    const input = page.locator('#movo-ai-prompt');
    const send = page.locator('.movo-ai-send');
    const jump = page.getByRole('button', { name: labels['Jump to latest'] || 'Jump to latest', exact: true });
    await input.waitFor();
    const record = async step => {
      await frame(page);
      const geometry = await page.evaluate(() => {
        const rect = element => {
          if (!element) return null;
          const { x, y, width, height, bottom } = element.getBoundingClientRect();
          return { x, y, width, height, bottom };
        };
        const log = document.querySelector('[role="log"]');
        const form = document.querySelector('.movo-ai-composer');
        const messages = log.querySelectorAll('article');
        const hit = el => {
          const r = rect(el);
          return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
        };
        return {
          width: innerWidth, height: visualViewport.height, dir: document.querySelector('.movo-app').dir,
          scrollY, thread: rect(log), prompt: rect(form.querySelector('textarea')), form: rect(form),
          last: rect(messages[messages.length - 1]), dock: rect(document.querySelector('.bottom-nav')),
          overflow: Math.max(document.documentElement.scrollWidth - innerWidth, log.scrollWidth - log.clientWidth),
          hit: [...form.querySelectorAll('.movo-ai-composer-bar button, textarea')].every(hit),
        };
      });
      results.push({ theme, language, step, ...geometry });
      check(geometry.overflow <= 1, step + ' overflows horizontally');
      check(geometry.hit, step + ' composer hit test');
      check(geometry.form.y >= 0 && geometry.form.bottom <= geometry.height + 1, step + ' keyboard covers composer');
      check(!geometry.dock || geometry.form.bottom <= geometry.dock.y + 1, step + ' composer overlaps dock');
      return geometry;
    };
    const ask = async question => {
      await input.fill(question);
      await send.click();
      await input.waitFor();
      await frame(page);
    };
    await input.fill('Draft');
    await page.keyboard.press('Enter');
    assert.equal(await input.inputValue(), 'Draft\n');
    assert.equal(await page.getByRole('article').count(), 0);
    await page.locator('.movo-ai-suggestions button').first().click();
    check(await input.inputValue() === 'Draft\n', 'suggestion lost draft');
    await ask('My balance? ' + 'abc123'.repeat(110));
    for (const question of ['My balance?', 'Upcoming renewals?', 'Any budget left?', 'My last transaction?', 'Total balance?']) {
      await ask(question);
    }
    const sent = await record('sent');
    check(sent.last.bottom <= sent.form.y && sent.last.bottom > 0, 'latest reply hidden after send');
    check(sent.dir === (rtl ? 'rtl' : 'ltr'), 'language direction');
    const readEarlier = async () => {
      await page.evaluate(() => window.scrollTo(0, 170));
      await frame(page);
    };
    await readEarlier();
    const draft = (rtl ? 'ملاحظات\n' : 'Weekend plans\n').repeat(10);
    await input.fill(draft);
    const before = await record('reading');
    check(await jump.isVisible(), 'no jump while reading');
    if (await jump.isVisible()) {
      const box = await jump.boundingBox();
      check(box.width >= 44 && box.height >= 44, 'jump target under 44px');
      await jump.focus();
      await page.keyboard.press('Enter');
      const after = await record('jumped');
      check(after.last.bottom <= after.form.y && after.last.bottom > 0, 'keyboard jump missed last reply');
      check(await jump.isHidden(), 'jump remained at bottom');
      check(await input.inputValue() === draft, 'jump lost draft');
    }
    await readEarlier();
    await ask('How much did I spend today?');
    const own = await record('from-history');
    check(own.scrollY > before.scrollY && own.last.bottom <= own.form.y, 'own send from history did not follow');
    await readEarlier();
    await input.fill(draft);
    const keyboard = async height => {
      await page.evaluate(h => {
        Object.defineProperty(visualViewport, 'height', { configurable: true, value: h });
        visualViewport.dispatchEvent(new Event('resize'));
      }, height);
      await frame(page);
    };
    await keyboard(310);
    const compact = await record('keyboard');
    check(compact.scrollY === before.scrollY, 'keyboard interrupted reading');
    await page.screenshot({ path: path.join(output, theme + '-keyboard.png'), clip: { x: 0, y: 0, width: compact.width, height: 310 } });
    await jump.click();
    await frame(page);
    const raised = await record('keyboard-jump');
    check(raised.last.bottom <= raised.form.y && raised.last.bottom > 0, 'keyboard jump missed reply');
    await ask('What is my balance?');
    const answered = await record('keyboard-send');
    check(answered.last.bottom <= answered.form.y && answered.last.bottom > 0, 'keyboard send missed reply');
    await readEarlier();
    await input.fill(draft);
    await keyboard(165);
    await record('short-keyboard');
    await page.evaluate(() => { delete visualViewport.height; visualViewport.dispatchEvent(new Event('resize')); });
    await record('restored');
    check(await input.inputValue() === draft, 'keyboard lost draft');
    for (const [width, height] of [[430, 932], [674, 898], [890, 626], [1280, 460]]) {
      await page.setViewportSize({ width, height });
      await frame(page);
      await record('resize-' + width);
      check(await input.inputValue() === draft, 'resize lost draft');
    }
  } finally { await page.close(); }
}

(async () => {
  fs.mkdirSync(output, { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH, args: ['--disable-dev-shm-usage'] });
  try {
    await profile(browser, 'light', 'en');
    await profile(browser, 'dark', 'ar');
  } finally {
    fs.writeFileSync(path.join(output, 'geometry.json'), JSON.stringify({ results, failures }, null, 2));
    await browser.close();
  }
  assert.deepEqual(failures, []);
  console.log(results.length + ' chat geometry and interaction checks passed');
})().catch(error => { console.error(error); process.exitCode = 1; });
