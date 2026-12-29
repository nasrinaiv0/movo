'use strict';
// Chromium with touch and an isolated guest. This measures the bundled JS,
// including the Android routing branch. It does not measure a physical WebView.
const {chromium}=require('playwright');
const {createMovoServer}=require('../serve-movo.cjs');
const {LEGAL_ACCEPTANCE_DATE,LEGAL_VERSION}=require('../../src/lib/legalVersion.js');
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs');

async function bench(){
  const server=createMovoServer({buildDir:path.resolve(process.env.MOVO_TEST_BUILD||'build')});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin='http://127.0.0.1:'+server.address().port;
  const output=process.env.QA_DIR||'/tmp/movo-tabs';
  fs.mkdirSync(output,{recursive:true});
  let browser;
  try{
    browser=await chromium.launch({executablePath:process.env.OWNER_QA_CHROME,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader']});
    for(const [mode,width,reduce] of [['android',412,false],['android',360,true],['ios',390,false]]){
      const page=await browser.newPage({viewport:{width,height:844},hasTouch:true,isMobile:true,serviceWorkers:'block',
        reducedMotion:reduce?'reduce':'no-preference'});
      page.setDefaultTimeout(8000);
      const failures=[];
      page.on('pageerror',e=>failures.push(e.name));
      await page.route('**/*',route=>{
        const url=new URL(route.request().url());
        return url.origin===origin&&!url.pathname.startsWith('/api/')&&route.request().method()==='GET'
          ?route.continue():route.abort();
      });
      await page.addInitScript(prefs=>{
        localStorage.setItem('movo.preferences.scope.v1.guest',JSON.stringify({version:1,ownerId:null,stickers:[],prefs}));
      },{theme:'light',language:'en',onboarded:true,tutorialSeen:true,planWelcomeSeen:true,
         legalAccepted:LEGAL_ACCEPTANCE_DATE,legalAcceptedRevision:LEGAL_VERSION,homeHero:'plain'});
      await page.goto(origin);
      await page.locator('.home-utility-pill').waitFor();
      await page.locator('#movo-splash, .movo-session-splash').first().waitFor({state:'detached'});
      // Let the real web vault initialize. After that expose only the platform
      // signal used by Capacitor, with no credentials and no native services.
      await page.evaluate(kind=>{
        if(kind==='android')window.androidBridge={};
        else {
          window.webkit={messageHandlers:{bridge:{}}};
          document.documentElement.classList.add('ios-interface');
        }
      },mode);
      await page.setViewportSize({width:width-1,height:844});
      await page.setViewportSize({width,height:844});
      await page.waitForTimeout(600);
      const cdp=await page.context().newCDPSession(page);
      const points=await page.locator('.bottom-nav .nav-item').evaluateAll(items=>items.map(item=>{
        const r=item.getBoundingClientRect();
        return {x:r.left+r.width/2,y:r.top+r.height/2};
      }));
      assert.equal(points.length,5);
      const finger=(type,index)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:index==null?[]:[points[index]]});
      const tap=async i=>{await finger('touchStart',i);await finger('touchEnd');};
      const view=name=>page.locator('main.screen[data-view="'+name+'"]').waitFor({state:'attached'});
      await tap(4);await view('Menu');
      assert.equal(await page.evaluate(()=>window.Capacitor.getPlatform()),mode);
      if(mode==='android')await page.locator('.platform-android').waitFor({state:'attached'});
      await page.waitForTimeout(450);
      const size=await page.locator('.bottom-nav').evaluate(el=>{
        const box=el.getBoundingClientRect();
        return [box.height,window.innerHeight-box.bottom,...[...el.querySelectorAll('button')].map(t=>t.getBoundingClientRect().height)];
      });
      console.log(mode,width,'geometry',size);
      await page.screenshot({path:path.join(output,mode+'-'+width+'.png')});
      if(mode==='ios'){
        // 54px dock with 4px padding and the minimum 6px safe-area gap.
        assert.deepEqual(size,[54,6,46,46,46,46,46]);
        await tap(2);
        await page.locator('.quick-add-sheet').waitFor();
        await page.keyboard.press('Escape');
        await page.locator('.quick-add-sheet').waitFor({state:'detached'});
        await page.close();
        continue;
      }
      assert.ok(size.slice(2).every(height=>height>=44));
      await page.evaluate(()=>{
        window.samples=[];
        const main=()=>document.querySelector('main.screen');
        let last=main();
        let up;
        document.addEventListener('pointerup',()=>{up=performance.now();},{capture:true});
        new MutationObserver(()=>{
          if(!up||last===main())return;
          last=main();
          const then=up;
          up=null;
          const result={target:last.dataset.view,commit:performance.now()-then};
          window.samples.push(result);
          requestAnimationFrame(()=>{
            result.frame=performance.now()-then;
            const s=getComputedStyle(last.firstElementChild);
            result.start=Number(s.opacity);
            result.stagger=Math.max(...[...last.children].map(x=>parseFloat(getComputedStyle(x).animationDelay)*1000));
          });
        }).observe(document.body,{childList:true,subtree:true});
      });
      for(const [index,name] of [[0,'Home'],[1,'Wallet'],[3,'Transactions'],[4,'Menu'],[0,'Home'],[3,'Transactions'],[1,'Wallet'],[4,'Menu'],[0,'Home'],[1,'Wallet'],[3,'Transactions'],[4,'Menu']]){
        await tap(index);
        await view(name);
        await page.waitForTimeout(410);
      }
      const samples=await page.evaluate(()=>window.samples);
      assert.equal(samples.length,12);
      for(const result of samples){
        assert.equal(result.stagger,0, 'Android tab content must start together');
        assert.equal(result.start,1,'Android tab content must be visible on its first frame');
      }
      const med=key=>samples.map(s=>s[key]).sort((a,b)=>a-b).slice(5,7).reduce((a,b)=>a+b)/2;
      console.log(mode,width,'median release to DOM and next frame (ms)',med('commit').toFixed(1),med('frame').toFixed(1),
        'min opacity',Math.min(...samples.map(s=>s.start)),'longest stagger',Math.max(...samples.map(s=>s.stagger)));
      fs.writeFileSync(path.join(output,mode+'-'+width+'.json'),JSON.stringify(samples,null,2));
      if(!reduce){
        await finger('touchStart',4);
        await finger('touchMove',1);
        await finger('touchEnd');
        await view('Wallet');
        await tap(3);
        await page.waitForTimeout(300);
        assert.equal(await page.locator('main.screen').getAttribute('data-view'),'Transactions',
          'The next tap must not be swallowed by the previous slide');
        await finger('touchStart',0);
        await finger('touchCancel');
        assert.equal(await page.locator('main.screen').getAttribute('data-view'),'Transactions');
        await page.locator('.bottom-nav [data-nav-target="Menu"]').press('Enter');
        await view('Menu');
        await tap(2);
        await page.locator('.quick-add-sheet').waitFor();
        assert.equal(await page.locator('.quick-add-sheet').count(),1);
        console.log('Slide, immediate tap, cancellation, keyboard and Quick add passed');
      }
      assert.deepEqual(failures,[]);
      await page.close();
    }
  }finally{await browser?.close();server.close();}
}
bench().catch(error=>{console.error(error);process.exitCode=1;});
