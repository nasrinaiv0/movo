// Node 26 + Playwright. Capture the exact offline sources including manual grey snow on old builds.
const { chromium } = require('playwright');
const { readFileSync } = require('node:fs');
const assert = require('node:assert/strict');
const { SEASONS, SEASON_SCENES } = require('../../src/lib/seasonalScenery.js');

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.OWNER_QA_CHROME, args: ['--disable-dev-shm-usage'] });
  try {
    const page = await browser.newPage({ viewport: { width: 1120, height: 520 }, deviceScaleFactor: 1 });
    await page.route('**/*', route => route.abort());
    const urls = SEASONS.map(season => {
      const src = SEASON_SCENES.find(s => s.season === season).src;
      return 'data:image/webp;base64,' + readFileSync('public' + src).toString('base64');
    });
    await page.evaluate(async sources => {
      document.body.style = 'margin:0;display:flex';
      await Promise.all(sources.map(async src => {
        const image = new Image();
        image.src = src;
        image.style = 'object-fit:cover;width:25vw;height:100vh';
        document.body.append(image);
        await image.decode();
      }));
    }, urls);
    assert.equal(await page.locator('img').count(), 4);
    await page.screenshot({ path: process.env.QA_OUTPUT || '/tmp/seasons.png' });
    console.log('Decoded all four offline sources', urls.map(s => s.length));
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
