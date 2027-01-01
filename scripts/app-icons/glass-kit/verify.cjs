'use strict';

// Local design QA only. Serve the built document from memory, reject network requests.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { chromium, webkit } = require('playwright');

async function check(engine, executablePath, html) {
  const browser = await engine.launch({ executablePath, headless: true });
  try {
    const page = await browser.newPage({ reducedMotion: 'reduce' });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const origin = 'http://studio.localhost/';
    await page.route(/^https?:/, route => {
      if (route.request().url() === origin) return route.fulfill({ contentType: 'text/html', body: html });
      errors.push('Unexpected network request');
      return route.abort();
    });
    await page.goto(origin);
    const button = name => page.getByRole('button', { name, exact: true });
    const canvas = page.locator('.art canvas');
    const texture = ({element, threshold}) => {
      const ctx = element.getContext('2d');
      const data = ctx.getImageData(170, 564, 390, 170).data;
      let delta = 0;
      for (let i = 0; i < data.length - 4; i += 4) {
        if ((i / 4 + 1) % 390 !== 0) delta += Math.abs(data[i] - data[i + 4]);
      }
      return delta > threshold && delta;
    };
    await page.waitForFunction(() =>
      document.querySelector('.art canvas')?.getContext('2d').getImageData(0, 0, 1, 1).data[3] === 255);
    const element = await canvas.elementHandle();
    const live = await page.evaluate(texture, { element, threshold: 0 });
    assert(live > 0, 'The glass must retain detail from the photo');
    const corner = el => Array.from(el.getContext('2d').getImageData(20, 20, 50, 50).data);
    const outside = await canvas.evaluate(corner);
    await page.getByLabel('Live refraction').uncheck();
    await page.waitForFunction(texture, { element, threshold: live * 2 });
    assert.deepEqual(await canvas.evaluate(corner), outside, 'The background outside the icon changed');

    await button('Clasp').click();
    await page.keyboard.press('ArrowRight');
    assert.equal(await button('Home screen').getAttribute('aria-pressed'), 'true');
    await button('Wallet').click();
    await button('Iris').click();
    await page.getByLabel('Light across the glass').uncheck();
    for (const width of [320, 390, 768, 840, 1440, 320]) {
      await page.setViewportSize({ width, height: 844 });
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Overflow at ' + width);
      assert(await page.evaluate(() => Array.from(document.querySelectorAll('button, a, h1, small')).every(el => {
        const rect = el.getBoundingClientRect();
        return rect.left >= 0 && rect.right <= innerWidth && el.scrollWidth <= el.clientWidth + 1;
      })), 'Clipped controls at ' + width);
    }

    for (const [index, name] of ['Wallet', 'AppStore', 'GooglePlay'].entries()) {
      await page.locator('.picker button').nth(index).click();
      const pending = page.waitForEvent('download');
      await page.getByRole('link', { name: /Download/ }).click();
      const download = await pending;
      const original = fs.readFileSync(path.join(__dirname, '../glass', name + '.png'));
      assert(fs.readFileSync(await download.path()).equals(original), name + ' export changed');
    }
    await page.locator('input[type=file]').setInputFiles(path.join(__dirname, 'Dunes.webp'));
    await page.waitForFunction(() =>
      document.querySelector('.art canvas')?.getContext('2d').getImageData(0, 0, 1, 1).data[3] === 255);
    assert.deepEqual(errors, []);
    console.log(engine.name() + ' passed the glass, controls, size and PNG checks');
  } finally {
    await browser.close();
  }
}

async function main() {
  const html = fs.readFileSync(process.argv[2]);
  await check(chromium, process.env.CHROMIUM_PATH, html);
  await check(webkit, process.env.WEBKIT_PATH, html);
}
main().catch(error => { console.error(error); process.exitCode = 1; });
