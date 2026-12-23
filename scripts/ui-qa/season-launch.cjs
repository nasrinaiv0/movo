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
    fs.mkdirSync(output,{recursive:true});
    for (const [width,height] of [[390,844],[1024,768]]) {
      await page.setViewportSize({width,height});
      for (const query of ['', '?scene=winter&festival=christmas', '?scene=spring&festival=eid',
        '?scene=summer&festival=diwali', '?scene=autumn&festival=halloween']) {
        await page.goto('http://localhost/'+query);
        assert.equal(await splash.getAttribute('data-mode'),null);
        assert.equal(await splash.getAttribute('data-landscape'),null);
        assert.equal(await splash.getAttribute('data-festival'),null);
        assert.equal(await splash.locator('.mv-weather,.mv-load-dots').count(),0);
        assert.equal(await splash.locator('.mv-sk').isVisible(),true);
        assert.equal([...seen].some(name=>name.startsWith('/seasons/')),false);
      }
      for (const colorScheme of ['light','dark']) {
        await page.emulateMedia({colorScheme});
        const visibility=await splash.evaluate(el=>{
          const card=el.querySelector('.mv-sk-card');
          const ctx=document.createElement('canvas').getContext('2d');
          const paint=color=>{
            ctx.fillStyle=color;
            ctx.fillRect(0,0,1,1);
            return ctx.getImageData(0,0,1,1).data[0];
          };
          const base=paint(getComputedStyle(card).backgroundColor);
          const line=paint(getComputedStyle(card,'::before').backgroundColor);
          return {delta:line-base,instant:['.mv-sk','.mv-sk-nav'].every(selector=>{
            const style=getComputedStyle(el.querySelector(selector));
            return style.opacity==='1' && style.animationName==='none';
          })};
        });
        assert.ok(visibility.instant);
        assert.ok(colorScheme==='light' ? visibility.delta <= -40 : visibility.delta >= 40,JSON.stringify(visibility));
        await page.screenshot({path:output+'/launch-'+width+'-'+colorScheme+'.png'});
      }
    }
    await page.goto('http://localhost/owner?scene=winter');
    // One whole logo at a time: green, black, platinum.
    const tops = await splash.locator('.loading-mark').evaluate(mark => [0, 2700, 4600].map(time => {
      mark.getAnimations({ subtree: true }).forEach(motion => { motion.pause(); motion.currentTime = time; });
      return [...mark.querySelectorAll('.lm')].filter(logo => getComputedStyle(logo).opacity === '1').pop().getAttribute('class');
    }));
    assert.deepEqual(tops, ['lm lm-color', 'lm lm-mono', 'lm lm-platinum']);
    const mark = splash.locator(':scope > svg:not(.movo-splash-decor)');
    for (const [width, height, min] of [[390,844,92],[768,1024,128],[1024,768,136],[1280,800,144],[1440,900,162]]) {
      await page.setViewportSize({ width, height });
      const box = await mark.boundingBox();
      assert.ok(box.width >= min && box.width <= 192, 'Logo width ' + box.width + ' at ' + width);
      if (width === 390) assert.equal(box.width, 92);
      assert.ok(box.y + box.height < (await splash.locator('.w').boundingBox()).y);
    }
    await page.emulateMedia({reducedMotion:'reduce',colorScheme:'dark'});
    await page.goto('http://localhost/owner?scene=summer');
    assert.equal(await splash.getAttribute('data-landscape'),null);
    assert.equal(await splash.getAttribute('data-mode'),'brand');
    assert.equal(await splash.locator('.loading-mark').evaluate(e=>e.getAnimations({subtree:true}).length),0);
    console.log('Verified plain launch on phone and desktop with fresh or cached seasons, plus owner and reduced motion.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
