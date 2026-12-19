'use strict';
// A real local build with synthetic guests. No network APIs or authenticated sessions.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium, webkit } = require('playwright');
const { createMovoServer } = require('../serve-movo.cjs');
const { LEGAL_ACCEPTANCE_DATE, LEGAL_VERSION } = require('../../src/lib/legalVersion.js');

const output = process.env.QA_OUTPUT || '/tmp/movo-home-header';
const sizes = [[280,653], [320,568], [320,690], [350,680], [359,744], [360,740], [375,812], [390,844],
  [430,932], [466,678], [674,898], [820,1180], [1024,600], [1280,460], [1440,900]];
const profiles = [
  ['light', {}],
  ['dark', { theme: 'dark' }],
  ['vivid', { sceneryVisibility: 100 }],
  ['vivid-dark', { sceneryVisibility: 100, theme: 'dark' }],
  ['holiday', { accent: 'pink' }],
  ['holiday-dark', { theme: 'dark' }],
  ['holiday-photo', { mascotStyle:'photo', theme:'dark' }],
  ['holiday-optout', { mascotStyle:'photo', seasonalDecor:false }],
  ['date', { layouts: { home: { hidden: ['balance'] } } }],
  ['scenery', { homeHero: 'scenery:wp-w116' }],
  ['large', { fontSize: 'largest', theme: 'dark', profileName: 'Alexandrianne-Josephina' }],
  ['date-hero', { homeHero: 'scenery:wp-w116', layouts: { home: { hidden: ['balance'] } } }],
  ['rtl', { language: 'ar', fontSize: 'largest' }],
  ['photo', { mascotStyle: 'photo' }],
];

async function profileRun(browser, origin, label, options, failures) {
  const page = await browser.newPage({ reducedMotion: 'reduce', serviceWorkers: 'block', viewport: { width: 320, height: 568 } });
  page.setDefaultTimeout(12000);
  page.on('pageerror', error => failures.push(error.message));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    return url.origin === origin && !url.pathname.startsWith('/api/') && route.request().method() === 'GET'
      ? route.continue() : route.abort();
  });
  await page.addInitScript(prefs => {
    localStorage.setItem('movo.preferences.scope.v1.guest', JSON.stringify({ version: 1, ownerId: null, stickers: [], prefs }));
  }, { theme: 'light', language: 'en', onboarded: true, tutorialSeen: true, planWelcomeSeen: true, logsSeenAt: Date.now(),
    legalAccepted: LEGAL_ACCEPTANCE_DATE, legalAcceptedRevision: LEGAL_VERSION, homeHero: 'plain', ...options });
  try {
    if (label.startsWith('holiday')) await page.addInitScript(() => {
      const key = 'movo.preferences.scope.v1.guest';
      const guest = JSON.parse(localStorage.getItem(key));
      if (guest?.prefs?.mascotStyle === 'photo') {
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 96;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#345476'; ctx.fillRect(0,0,96,96);
        ctx.fillStyle = '#fff'; ctx.font = 'bold 48px sans-serif'; ctx.fillText('A',30,65);
        guest.prefs.mascot = canvas.toDataURL('image/jpeg');
        localStorage.setItem(key,JSON.stringify(guest));
      }
      localStorage.setItem('movo.appConfig.v1', JSON.stringify({ rows: [
        { key: 'seasonal_theme', value: { mode: 'theme', theme: 'christmas', holidays: ['christmas'], startsOn: '', endsOn: '', christmasBonnets: true, profileDecorations: true } },
      ] }));
    });
    await page.goto(origin, { waitUntil: 'domcontentloaded' });
    await page.locator('.home-utility-pill').waitFor();
    await page.locator('#movo-splash, .movo-session-splash').first().waitFor({ state: 'detached' });
    await page.evaluate(() => document.fonts.ready);
    for (const [width,height] of sizes) {
      await page.setViewportSize({ width, height });
      const mode = width >= 1100 ? 'desktop' : width >= 768 ? 'tablet' : 'phone';
      await page.locator('.movo-app.layout-' + mode).waitFor();
      await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
      // Chromium animates the new side rail on rotation. Wait for its finite entrance, including reduced motion.
      await page.waitForFunction(() => !document.querySelector('.side-nav')?.getAnimations({ subtree: true })
        .some(a => (a.pending || a.playState === 'running') && Number.isFinite(a.effect?.getComputedTiming().endTime)));
      const id = label + '-' + width + 'x' + height;
      const result = await page.locator('main .home-header').evaluate(header => {
        const bounds = selector => header.querySelector(selector).getBoundingClientRect();
        const greeting = bounds('.home-greeting');
        const avatar = bounds('.ram-mascot, .mascot');
        const controls = bounds('.home-utility-pill');
        const buttons = [...header.querySelectorAll('.home-utility-pill button, .home-period-filter')];
        const boxes = buttons.map(b => b.getBoundingClientRect());
        const overlap = (a, b) => Math.min(a.right, b.right) > Math.max(a.left, b.left) + 1 &&
          Math.min(a.bottom, b.bottom) > Math.max(a.top, b.top) + 1;
        return {
          height: Math.round(header.getBoundingClientRect().height),
          inRow: Math.abs(greeting.y + greeting.height / 2 - controls.y - controls.height / 2) <= 14,
          greetingWidth: Math.round(greeting.width),
          count: buttons.length,
          misses: boxes.flatMap((r, i) => {
            const at = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
            return buttons[i].contains(at) ? [] : [at?.tagName + '.' + at?.getAttribute('class')];
          }),
          reachable: boxes.every((r, i) => r.width >= 44 && r.height >= 44 && r.left >= -1 && r.right <= innerWidth + 1 &&
            buttons[i].contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)) &&
            !overlap(avatar, r) && !overlap(greeting, r) && boxes.slice(i + 1).every(other => !overlap(other, r))),
          inBounds: header.scrollWidth <= header.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth + 1,
          rtl: getComputedStyle(header).direction === 'rtl',
        };
      });
      if (!label.startsWith('date')) {
        const accessible = await page.locator('.notched-box').first().evaluate(el => {
          const buttons = [el.querySelector('.in-notch'), el.querySelector('.balance-label button')];
          const boxes = buttons.map(b => b.getBoundingClientRect());
          const title = el.querySelector('.balance-label-text').getBoundingClientRect();
          return boxes.every((box, i) => box.width >= 44 && box.height >= 44 &&
            buttons[i].contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2))) &&
            Math.max(title.right, boxes[1].right) <= boxes[0].left + 1;
        });
        if (!accessible) failures.push([id, 'balance controls']);
      }
      const withDate = label.startsWith('date');
      const regular = !withDate && label !== 'scenery';
      if (!result.inBounds || !result.reachable || result.count !== (withDate ? 4 : 3) ||
        result.rtl !== (label === 'rtl') || result.greetingWidth < 44 ||
        (regular && (!result.inRow || result.height > 96)) || (label === 'date' && result.height > 120)) {
        failures.push([id, result]);
      }
      if ((width === 320 && height === 568) || (label === 'light' && [390,820,1440].includes(width))) {
        console.log(id, JSON.stringify(result));
        await page.screenshot({ path: path.join(output, id + '.png') });
      }
    }
    await page.setViewportSize({ width: 320, height: 568 });
    if (label.startsWith('holiday')) {
      const header = page.locator('main .home-header');
      assert.equal(await header.locator('.home-glimmer, .season-decor').count(), 0);
      assert.equal(await header.locator('[data-christmas-bonnet]').count(), options.mascotStyle === 'photo' ? 0 : 1);
      assert.equal(await header.locator('.has-photo [data-profile-holiday="christmas"]').count(), label === 'holiday-photo' ? 1 : 0);
      assert.match(await header.locator('.home-greeting small').textContent(), /^(Good morning|Good afternoon|Good evening|Hello),$/);
    }
    if (label === 'rtl') {
      const eye = page.locator('.balance-label button').first();
      const original = await eye.getAttribute('aria-label');
      await eye.click();
      assert.notEqual(await eye.getAttribute('aria-label'), original);
      await eye.click();
      assert.equal(await eye.getAttribute('aria-label'), original);
      await page.locator('.in-notch').first().click();
      await page.locator('.home-period-options').waitFor();
    }
    if (label === 'date') {
      await page.locator('header .home-period-filter').click();
      await page.locator('.home-period-options').waitFor();
    }
    if (label === 'light') {
      await page.getByRole('button', { name: 'Search', exact: true }).first().click();
      await page.getByRole('dialog').first().waitFor();
      await page.keyboard.press('Escape');
      await page.getByRole('dialog').first().waitFor({ state: 'detached' });
      await page.locator('.home-utility-pill button').nth(1).click();
      await page.locator('main[data-view="Notifications"]').waitFor();
      await page.locator('nav [data-nav-target="Home"]:visible').first().click();
      await page.locator('.home-utility-pill button').last().click();
      await page.locator('main[data-view="Settings"]').waitFor();
    }
  } finally { await page.close(); }
}

async function run() {
  fs.mkdirSync(output, { recursive: true });
  const server = createMovoServer({ buildDir: path.resolve('build') });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = 'http://127.0.0.1:' + server.address().port;
  const failures = [];
  let browser;
  try {
    browser = process.env.QA_BROWSER === 'webkit' ? await webkit.launch()
      : await chromium.launch({ executablePath: process.env.OWNER_QA_CHROME, args: ['--disable-dev-shm-usage'] });
    for (const [label, options] of profiles) await profileRun(browser, origin, label, options, failures);
    fs.writeFileSync(path.join(output, 'failures.json'), JSON.stringify(failures, null, 2));
    assert.equal(failures.length, 0, JSON.stringify(failures.slice(0, 4)));
    console.log('PASS', profiles.length * sizes.length, 'Home header layouts, utilities and date selection');
  } finally {
    await browser?.close();
    server.close();
  }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
