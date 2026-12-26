'use strict';
// Run BABEL_ENV=development MOVO_UI_QA_ENTRY=galaxy node scripts/ui-qa/build.cjs first.
// All requests are served from the loopback fixture or aborted. No live accounts.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const origin = 'http://127.0.0.1:4548';
const folder = process.env.QA_OUTPUT || '/tmp/movo-galaxy';
fs.mkdirSync(folder, {recursive:true});

async function checkWardrobe(page, query, expected) {
  await page.goto(origin + '/?wardrobe' + query);
  await page.locator('#wardrobe').waitFor();
  await page.evaluate(() => Promise.all([...document.images].map(img => img.decode())));
  const portraits = await page.locator('#wardrobe .gx-portrait').evaluateAll(items => items.map(item => {
    const frame = item.getBoundingClientRect();
    const image = item.querySelector('.gx-drawing img');
    const accessories = [...item.querySelectorAll('.gx-costume g[data-mascot-costume]')];
    const hat = accessories[0]?.getBoundingClientRect();
    return {
      pose: item.dataset.expression,
      // Angry portraits share sprite sheets. Count distinct frames, not just image URLs.
      sprite: image && [image.currentSrc, image.style.left, image.style.top].join('|'),
      costumes: accessories.map(el => el.dataset.mascotCostume),
      fits: hat && hat.top >= frame.top - 1 && hat.bottom < frame.top + frame.height * .38 &&
        hat.left >= frame.left && hat.right <= frame.right && hat.width >= 20 && hat.height > 0,
    };
  }));
  const label = query || 'off';
  assert.equal(portraits.length, 84, label);
  for (const pose of ['calm', 'happy', 'concerned', 'surprised', 'sit', 'jump', 'angry']) {
    const row = portraits.filter(item => item.pose === pose);
    assert.equal(row.length, 12, label + ' ' + pose);
    assert.equal(new Set(row.map(p => p.sprite).filter(Boolean)).size, 12, label + ' ' + pose + ' missing sign');
  }
  portraits.forEach(({ pose, costumes, fits }, index) => {
    const location = label + ' ' + pose + ' portrait ' + (index % 12 + 1);
    assert.deepEqual(costumes, expected ? [expected] : [], location);
    if (expected) assert.ok(fits, location + ' must stay inside the sprite and above the eyes');
  });
}

async function run() {
  const browser = await chromium.launch({executablePath: process.env.OWNER_QA_CHROME, args:['--no-sandbox','--disable-dev-shm-usage',
    // First without WebGL: the character hops instead. checkChase() starts a second browser with it.
    '--disable-3d-apis']});
  try {
    const page = await browser.newPage({viewport:{width:390,height:844}});
    const errors = [];
    page.on('pageerror', error => { errors.push(error.message); console.error(error.message); });
    page.setDefaultTimeout(6000);
    let missing = null;
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      const name = path.basename(url.pathname) || 'index.html';
      if (name === missing) return route.abort();
      if (url.origin === origin && /^\/wallpapers\/img\/w[0-9]+(?:-t)?\.webp$/.test(url.pathname))
        return route.fulfill({path:path.join('public/wallpapers/img', name)});
      if (url.origin !== origin || !/^(index\.html|qa\.js|[a-f0-9]+\.webp)$/.test(name)) return route.abort();
      return route.fulfill({path: path.join('/tmp/movo-ui-qa',name)});
    });
    const shot = name => page.screenshot({path:path.join(folder,name+'.png')});
    const pose = name => page.locator('.gx-perch[data-pose="'+name+'"]').waitFor();
    const goto = async query => {
      await page.goto(origin+'/?'+query);
      await page.locator('.screen-header, .scenery-settings, .skeleton').first().waitFor();
    };
    await page.setViewportSize({width:1200,height:700});
    // Keep the legacy evergreen bonnet path distinct from owner-selected outfits.
    await checkWardrobe(page, '&festive', null);
    assert.equal(await page.locator('.gx-costume g[data-christmas-bonnet]').count(), 0);
    await shot('wardrobe');
    for (const id of ['christmas', 'new_year', 'lunar_new_year', 'valentines', 'eid', 'halloween', 'diwali']) {
      await checkWardrobe(page, '&costume=' + id, id === 'christmas' ? null : id);
      await shot('wardrobe-' + id);
    }
    await checkWardrobe(page, '&costume=unknown', null);
    await checkWardrobe(page, '', null);
    console.log('PASS 588 holiday portraits, Christmas hat exclusions, unknown and disabled outfits');
    for (const [width,height,theme,sign] of [[390,844,'dark','scorpio'],[320,568,'light','pisces'],[430,932,'light','gemini'],
      [768,1024,'dark','sagittarius'],[1280,800,'light','aries'],[844,390,'dark','leo']]) {
      await page.setViewportSize({width,height});
      await goto('sign='+sign+'&theme='+theme+(width===390 || width===320?'&festive':''));
      assert.equal(await page.locator('.gx-perch .gx-costume').count(),0);
      await pose('calm');
      await page.waitForTimeout(380);
      await shot('home-'+width);
      const area = page.locator('.gx-play');
      const start = await area.boundingBox();
      const check = async () => assert.ok(await page.evaluate(() => {
        const rect = selector => document.querySelector(selector).getBoundingClientRect();
        const box = rect('.gx-perch .gx-portrait'), balance = rect('.balance-card');
        const utilities = rect('.home-utility-pill'), name = rect('.home-greeting');
        return box.left >= 0 && box.right <= innerWidth && box.bottom <= balance.top+1 &&
          box.right <= Math.min(name.left,utilities.left)+1 && box.top >= -1 && rect('.home-header').height <= 132 &&
          document.documentElement.scrollWidth <= innerWidth+1;
      }), 'Character remains clear of utilities and balances at '+width);
      await check();
      await area.click({position:{x:start.width-4,y:start.height/2}});
      await pose('jump');
      await page.waitForTimeout(220);
      if (width===390) await shot('leap');
      await check();
      await pose('happy');
      await pose('sit');
      await check();
      if (width===390 || width===320) await shot('seated-'+width);
      await page.locator('.ram-bubble-link').click();
      await page.locator('[data-galaxy-sign="pisces"]').waitFor();
      await page.waitForTimeout(420);
      await shot('picker-'+width);
      assert.equal(await page.locator('[data-galaxy-sign]').count(),12);
      assert.equal(await page.locator('.gx-picker').evaluate(n=>n.scrollWidth<=n.clientWidth+1),true);
      await page.locator('[data-galaxy-sign="taurus"]').click();
      await page.locator('.gx-actions .primary-button').click();
      await page.locator('.gx-play[aria-label*="Taurus"]').waitFor();
      assert.equal(await page.locator('.movo-app.habitat-garden').count(),1);
      console.log('PASS',width,theme,sign);
    }
    await page.setViewportSize({width:390,height:844});
    await page.emulateMedia({reducedMotion:'reduce'});
    await goto('spent=90');
    await pose('concerned');
    await page.locator('.gx-play').click();
    assert.equal(await page.locator('.gx-orbit').evaluate(n=>n.getAnimations({subtree:true}).length),0);
    await goto('compact&spent=10');
    await pose('happy');
    assert.equal(await page.locator('.balance-card').count(),0);
    await page.emulateMedia({reducedMotion:'no-preference'});
    for (const query of ['expired','tier=pro','tier=free']) {
      await goto(query);
      assert.equal(await page.locator('.gx-orbit,.hero-galaxy').count(),0);
      await page.locator('.ram-stage').click();
      await page.locator('.ram-bubble-link').click();
      await page.locator('[data-chip]').filter({hasText:'Galaxy'}).click();
      await page.locator('.gx-actions .primary-button').click();
      assert.equal(await page.evaluate(()=>window.upgrade),'premiumMascots');
      await goto('settings&'+query);
      assert.equal(await page.locator('[aria-label="Match my mascot"]').count(),0);
      assert.equal(await page.locator('.movo-app.has-mascot-scene').count(),0);
    }
    await goto('settings&sign=virgo');
    const effect = () => page.locator('.movo-app').evaluate(n =>
      [...n.classList].find(c=>c.startsWith('habitat-'))?.slice('habitat-'.length) || null);
    assert.equal(await effect(), 'garden');
    await page.locator('[aria-label="Match my mascot"]').click();
    assert.equal(await effect(), null);
    await page.locator('[aria-label="Match my mascot"]').click();
    assert.equal(await effect(), 'garden');
    await page.locator('.winter-picks button').first().click();
    assert.equal(await effect(), null, 'Selecting a manual background should turn matching off');
    await page.locator('[aria-label="Match my mascot"]').click();
    assert.equal(await effect(), 'garden');
    await page.locator('[aria-label="Pause animation"]').click();
    assert.equal(await page.locator('.movo-app.mascot-paused').count(), 1);
    await shot('matching-preferences');
    await page.locator('[aria-label="Pause animation"]').click();
    await goto('sign=pisces&transaction');
    await page.locator('.tx-save').click();
    await page.locator('.tx-save[aria-busy="true"]').waitFor();
    assert.equal(await page.locator('.logged-burst').count(),0);
    await page.waitForTimeout(350);
    assert.match(await page.locator('.tx-save').evaluate(el => getComputedStyle(el).backgroundImage), /webp/);
    await shot('pending');
    await page.evaluate(()=>window.completeSave(false));
    await page.locator('.tx-save[aria-busy="false"]').waitFor();
    assert.equal(await page.locator('.logged-burst').count(),0);
    await page.locator('.tx-save').click();
    await page.evaluate(()=>window.completeSave(true));
    await page.locator('.logged-burst .gx-portrait').waitFor();
    await page.waitForTimeout(420);
    await shot('saved');
    console.log('PASS reduced motion, compact, locked and expired plans, manual override, pending, failure and confirmed save');
    const canvasState = () => page.locator('.gx-weather').first().evaluate(c => c.toDataURL());
    const scenes = new Map();
    for (const [id, expected] of Object.entries({
      aries:'ember',taurus:'garden',gemini:'nebula',cancer:'water',leo:'dunes',virgo:'garden',libra:'sky',
      scorpio:'dunes',sagittarius:'nebula',capricorn:'water',aquarius:'water',pisces:'water',
    })) {
      await goto('sign='+id+'&spent=110');
      await pose('angry');
      assert.equal(await effect(),expected);
      await page.waitForTimeout(350);
      await page.locator('.home-header').screenshot({path:path.join(folder,'angry-'+id+'.png')});
      if (scenes.has(expected)) continue;
      scenes.set(expected,id);
      const pixels = await page.locator('.gx-weather').evaluate(el => el.toDataURL());
      await page.waitForTimeout(200);
      assert.ok(await page.locator('.gx-weather').evaluate((el,before) => el.toDataURL() !== before,pixels),expected + ' should move');
    }
    console.log('PASS twelve angry expressions and six changing canvas scenes');
    await goto('sign=pisces');
    const fish = page.locator('.gx-koi');
    assert.equal(await fish.count(),2);
    const start = await fish.first().boundingBox();
    await page.waitForTimeout(560);
    assert.ok(Math.abs(start.x - (await fish.first().boundingBox()).x)>2);
    await page.locator('.gx-play').press('Enter');
    await pose('jump');
    await page.locator('.ram-bubble.is-open').waitFor();
    await page.keyboard.press('Escape');
    await page.locator('.ram-bubble:not(.is-open)').waitFor({state:'attached'});
    assert.equal(await page.locator('.gx-play').evaluate(el=>document.activeElement===el),true);
    await goto('sign=pisces&paused');
    await pose('calm');
    assert.equal(await fish.first().evaluate(el=>el.getAnimations({subtree:true}).length),0);
    const still = await canvasState();
    await page.waitForTimeout(200);
    assert.ok(still === await canvasState());
    await goto('sign=pisces');
    await page.evaluate(()=>document.documentElement.classList.add('ios-reduce-motion'));
    await page.locator('.gx-orbit[data-moving=false]').waitFor({state:'attached'});
    assert.equal(await fish.first().evaluate(el=>el.getAnimations({subtree:true}).length),0);
    await goto('sign=pisces&plush&spent=120');
    assert.equal(await effect(),'water');
    assert.equal(await page.locator('.plush-flush').count(),4);
    await goto('sign=pisces&plush&spent=90');
    assert.equal(await page.locator('.plush-flush').count(),0);
    await goto('normal&spent=110');
    await page.locator('.aries-flush').waitFor({state:'attached'});
    assert.equal(await effect(),null);
    await goto('sign=pisces&off');
    assert.equal(await page.locator('.gx-atmosphere').count(),0);
    const portraitURL = await page.locator('.gx-drawing img').getAttribute('src');
    missing = path.basename(portraitURL);
    await goto('sign=pisces&off');
    await page.locator('.gx-drawing > svg').waitFor();
    assert.equal(await page.locator('.gx-koi').count(),0);
    missing = null;
    await page.evaluate(()=>window.dispatchEvent(new Event('online')));
    await page.locator('.gx-drawing img').evaluate(img=>img.decode());
    assert.equal(await page.locator('.gx-koi').count(),2);
    await goto('sign=virgo&loading');
    assert.match(await page.locator('.skeleton-line').first().evaluate(el=>getComputedStyle(el).backgroundImage),/webp/);
    await shot('garden-loading');
    console.log('PASS Pisces swim, keyboard, pause, iOS reduced motion, Plush, Aries, opt-out and in-app loading');
    for (const width of [320,375,390,430,768,1024,1440]) {
      await page.setViewportSize({width,height:804});
      await goto('sign=pisces&compact&rtl&name=Alexandra&scale=1.22&font=large');
      await pose('calm');
      await page.waitForTimeout(250);
      const bounds = await page.evaluate(() => {
        const rect = selector => document.querySelector(selector).getBoundingClientRect();
        const avatar = rect('.gx-perch .gx-portrait'), pill = rect('.home-period-filter');
        const date = document.querySelector('.home-period-filter');
        return {fits:document.documentElement.scrollWidth<=innerWidth && avatar.left>=rect('.home-greeting').right-1 &&
          avatar.left>=rect('.home-utility-pill').right-1 && avatar.right<=innerWidth && avatar.top>=-1 &&
          pill.width>=44 && pill.height>=44 && date.scrollWidth<=date.clientWidth+1, pill:pill.width, height:rect('.home-header').height};
      });
      assert.equal(bounds.fits,true,'RTL geometry at '+width+' '+JSON.stringify(bounds));
      await page.locator('.home-period-filter').click();
      await page.locator('.home-period-options').waitFor();
    }
    assert.deepEqual(errors,[]);
    console.log('PASS seven scaled RTL widths and compact date selector');
  } finally { await browser.close(); }
}
/** With WebGL the C++ engine plays the chase. Its canvas exists only while something runs on it. */
async function checkChase() {
  const browser = await chromium.launch({executablePath: process.env.OWNER_QA_CHROME, args:['--no-sandbox','--disable-dev-shm-usage',
    '--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
  try {
    for (const [width, height, query] of [[390, 844, 'sign=cancer'], [320, 568, 'sign=leo&rtl&theme=dark']]) {
      const page = await browser.newPage({viewport:{width,height}});
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      page.setDefaultTimeout(12000);
      await page.route('**/*', route => {
        const name = path.basename(new URL(route.request().url()).pathname) || 'index.html';
        return /^(index\.html|qa\.js|[a-f0-9]+\.webp)$/.test(name) ? route.fulfill({path: path.join('/tmp/movo-ui-qa', name)}) : route.abort();
      });
      await page.goto(origin + '/?' + query);
      await page.locator('.gx-perch[data-pose="calm"]').waitFor();
      const header = await page.locator('.home-header').boundingBox();
      await page.waitForTimeout(1500);
      assert.equal(await page.locator('canvas:not(.gx-weather)').count(), 0);
      await page.locator('.gx-play').click();
      await page.locator('.gx-perch[data-performing="true"]').waitFor({state:'attached'});
      assert.deepEqual(await page.locator('.home-header').boundingBox(), header, 'The chase must not move the header');
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      assert.ok(await page.locator('.gx-performance').evaluate(el => getComputedStyle(el).pointerEvents === 'none'));
      await page.screenshot({path: path.join(folder, 'chase-home-' + width + '.png')});
      await page.locator('.gx-perch[data-performing="false"][data-pose="happy"]').waitFor();
      await page.locator('.gx-performance').waitFor({state:'detached'});
      await page.locator('.gx-perch[data-pose="sit"]').waitFor();
      await page.locator('.gx-play').click();
      await page.locator('.ram-bubble-link').click();
      const chase = page.locator('.gx-stage .gx-chase[data-state="running"]');
      await chase.waitFor();
      assert.equal(await page.locator('.gx-performance canvas').count(), 1);
      await page.locator('[data-face="calm"]').click();
      await page.locator('.gx-performance').waitFor({state:'detached'});
      await page.locator('[data-galaxy-sign="taurus"]').click();
      await page.locator('.gx-stage').scrollIntoViewIfNeeded();   // it rests while it is scrolled away
      await chase.waitFor();
      await page.locator('.gx-performance canvas').evaluate(c => c.getContext('webgl2').getExtension('WEBGL_lose_context').loseContext());
      await page.locator('.gx-chase[data-state="failed"] .gx-watching').waitFor();
      assert.equal(await page.locator('.gx-performance').count(), 0);
      assert.deepEqual(errors, []);
      await page.close();
    }
    console.log('PASS engine chase on Home and in the picker, released afterwards, lost graphics fall back to the still character');
  } finally { await browser.close(); }
}
Promise.all([process.argv.includes('--chase') || run(), checkChase()]).catch(error => { console.error(error); process.exitCode=1; });
