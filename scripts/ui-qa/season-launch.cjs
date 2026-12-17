// Exercise the actual pre-React shell, without connecting to customer or owner services.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const output = process.env.QA_DIR || '/tmp/season-results';
const mime = { js: 'text/javascript', css: 'text/css', webp: 'image/webp', svg: 'image/svg+xml' };
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.OWNER_QA_CHROME, args: ['--disable-dev-shm-usage'] });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const seen = new Set();
    await page.route('**/*', route => {
      const { pathname, searchParams } = new URL(route.request().url());
      if (pathname === '/' || pathname === '/owner') {
        seen.clear();
        const html = fs.readFileSync('public/index.html', 'utf8').replaceAll('%PUBLIC_URL%', '');
        return route.fulfill({ contentType: 'text/html', body: html });
      }
      if (pathname === '/shadow/color-mark.png') return route.fulfill({ path: 'public' + pathname, contentType: 'image/png' });
      if (!/^\/(?:splash.js|seasons\/[a-z-]+\.(?:css|webp|svg))$/.test(pathname) || searchParams.size) return route.abort();
      if (pathname === '/seasons/summer.webp') return route.abort();
      seen.add(pathname);
      return route.fulfill({ path: 'public' + pathname, contentType: mime[pathname.split('.').pop()] });
    });
    await page.addInitScript(() => {
      const query = new URLSearchParams(location.search);
      const d = new Date();
      const day = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0,10);
      const scene = { landscape: query.get('scene'), festival: query.get('festival'), animate: true };
      if (scene.landscape) localStorage.setItem('movo.splash.v1', JSON.stringify({ v: 1, scenes: { [day]: scene } }));
    });
    const splash = page.locator('#movo-splash');
    const animation = () => splash.locator('.mv-weather').evaluate(el => getComputedStyle(el, '::after').animationName);
    await page.goto('http://localhost/');
    assert.ok(await splash.getAttribute('data-landscape'));
    assert.equal(await splash.locator('.mv-load-dots').count(), 0);
    const colours = await splash.locator('.mv-wallet-palette path').first().evaluate(path => {
      const motion = path.getAnimations()[0];
      motion.pause();
      return [0, 700, 1400].map(time => {
        motion.currentTime = time;
        return getComputedStyle(path).fill;
      });
    });
    assert.equal(new Set(colours).size, 3);
    for (const time of [0, 700, 1400]) {
      await splash.locator(".mv-wallet-palette").evaluate(group => {
        for (const motion of group.getAnimations({subtree:true})) motion.pause();
      });
      await splash.locator(".mv-wallet-palette").evaluate((group, at) => {
        for (const motion of group.getAnimations({subtree:true})) motion.currentTime = at;
      }, time);
      await page.screenshot({ path: output + "/wallet-" + time + ".png" });
    }
    for (const [scene, name, holiday] of [
      ['winter','mv-breeze','christmas'], ['spring','mv-breeze','eid'],
      ['summer','mv-roll','diwali'], ['autumn','mv-gust','halloween'],
      ['winter','mv-breeze','new_year'], ['spring','mv-breeze','valentines'],
      ['winter','mv-breeze','lunar_new_year'],
    ]) {
      await page.goto('http://localhost/?scene=' + scene + '&festival=' + holiday);
      assert.equal(await splash.getAttribute('data-festival'), holiday);
      assert.equal(await splash.getAttribute('data-mode'), 'brand');
      assert.equal(await animation(),name);
      assert.ok(seen.has('/seasons/' + scene + '-small.webp'));
      assert.match(await splash.evaluate(el => getComputedStyle(el, '::after').backgroundImage), /\.svg/);
      await page.screenshot({ path: output + '/' + holiday + '.png' });
    }
    await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'dark' });
    await page.goto('http://localhost/?scene=winter&festival=invalid');
    assert.equal(await splash.getAttribute('data-festival'),null);
    assert.equal(await animation(),'none');
    assert.equal(await splash.locator('.mv-wallet-palette path').first().evaluate(e => e.getAnimations().length), 0);
    await page.goto('http://localhost/owner?scene=summer');
    assert.equal(await splash.getAttribute('data-landscape'),null);
    console.log('Verified first launch, 4 landscapes, 7 holidays, summer fallback, reduced motion, invalid festival and owner exclusion');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
