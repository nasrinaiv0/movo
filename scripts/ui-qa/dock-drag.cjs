'use strict';
// Exercise real pointer capture in the compiled app with a local-only fictional guest.
const { chromium, webkit } = require('playwright');
const { createMovoServer } = require('../serve-movo.cjs');
const { LEGAL_ACCEPTANCE_DATE, LEGAL_VERSION } = require('../../src/lib/legalVersion.js');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

async function run() {
  const output = process.env.QA_DIR || '/tmp/movo-drag';
  fs.mkdirSync(output,{recursive:true});
  const server = createMovoServer({buildDir:path.resolve('build')});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin = 'http://127.0.0.1:'+server.address().port;
  let browser;
  try {
    browser = process.env.QA_BROWSER === 'webkit' ? await webkit.launch()
      : await chromium.launch({executablePath:process.env.OWNER_QA_CHROME,args:['--disable-dev-shm-usage']});
    for (const [width,language] of [[440,'en'],[375,'ar']]) {
      const page = await browser.newPage({viewport:{width,height:920},serviceWorkers:'block',hasTouch:true,isMobile:true});
      page.setDefaultTimeout(12000);
      await page.route('**/*',route=>{
        const url=new URL(route.request().url());
        return url.origin===origin && !url.pathname.startsWith('/api/') && route.request().method()==='GET'
          ? route.continue() : route.abort();
      });
      await page.addInitScript(prefs=>{
        localStorage.setItem('movo.preferences.scope.v1.guest',JSON.stringify({version:1,ownerId:null,stickers:[],prefs}));
      },{theme:'dark',language,accent:'purple',onboarded:true,tutorialSeen:true,planWelcomeSeen:true,
        legalAccepted:LEGAL_ACCEPTANCE_DATE,legalAcceptedRevision:LEGAL_VERSION,homeHero:'plain',
        seasonalScenery:true,fallingSnow:true,sceneryVisibility:100});
      await page.goto(origin);
      await page.locator('.home-utility-pill').waitFor();
      await page.locator('#movo-splash, .movo-session-splash').first().waitFor({state:'detached'});
      await page.locator('.season-scenery').waitFor({state:'attached'});
      assert.equal(await page.locator('.season-scenery[data-festival],.mv-weather,.app-shell.has-snow').count(),0);
      const tabs=page.locator('.bottom-nav .nav-item');
      const points=await tabs.evaluateAll(items=>items.map(item=>{
        const r=item.getBoundingClientRect();
        return {x:r.x+r.width/2,y:r.y+r.height/2};
      }));
      assert.equal(points.length,5);
      const y=points[0].y;
      const touch = width === 440 && browser.browserType() === chromium
        ? await page.context().newCDPSession(page) : null;
      const finger = (type, x) => touch.send('Input.dispatchTouchEvent',
        {type, touchPoints: type === 'touchEnd' ? [] : [{x, y}]});
      if (touch) await finger('touchStart',points[0].x);
      else {
        await page.mouse.move(points[0].x,y);
        await page.mouse.down();
      }
      const pill=page.locator('.bottom-nav .nav-pill');
      for (const index of [3,1,2,4,0,3]) {
        // Chromium queues touch samples. Measure at the end of the delivered
        // pointer event, before any subsequent animation frame can hide lag.
        await pill.evaluate(el=>{
          window.sample = new Promise(resolve=>{
            const timer = setTimeout(()=>resolve(null),2000);
            document.addEventListener('pointermove',event=>{
              clearTimeout(timer);
              const rect=el.getBoundingClientRect();
              resolve({input:event.clientX,x:rect.left+rect.width/2,motion:getComputedStyle(el).transitionProperty,
                active:[...el.parentElement.querySelectorAll('.nav-item')].findIndex(b=>b.classList.contains('nav-active'))});
            },{once:true});
          });
        });
        if (touch) await finger('touchMove',points[index].x);
        else await page.mouse.move(points[index].x,y);
        const actual=await page.evaluate(()=>window.sample);
        assert.ok(actual && Math.abs(actual.input-points[index].x)<2,JSON.stringify({actual,index}));
        assert.equal(actual.active,index);
        assert.ok(!/translate|all/.test(actual.motion),actual.motion);
        assert.ok(Math.abs(actual.x-points[index].x)<2, JSON.stringify({actual,target:points[index].x,width,index}));
      }
      await page.screenshot({path:path.join(output,'drag-'+width+'.png')});
      if (touch) await finger('touchEnd');
      else await page.mouse.up();
      await page.locator('.screen[data-view="Transactions"]').waitFor();
      await page.waitForFunction(()=>!document.querySelector('.bottom-nav .is-settling'));
      assert.equal(await tabs.nth(3).getAttribute('aria-current'),'page');
      console.log('PASS',width,language,'drag reversals, seasonal landscape, release to Transactions');
      await page.close();
    }
  } finally { await browser?.close(); server.close(); }
}
run().catch(error=>{console.error(error);process.exitCode=1;});
