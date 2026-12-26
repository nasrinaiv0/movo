'use strict';
// Isolated UI QA only. Requires Playwright and a local server for a build made with a fictitious
// REACT_APP_SUPABASE_URL=https://example.supabase.co (e.g. "serve -s build -l 3000"). Uses a fictitious Supabase session and intercepted API.
// Never use live customer tokens, owner ids, or service-role credentials.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {checkOwnerLayout}=require('./owner-layout.cjs');
const origin=process.env.OWNER_QA_URL||'http://127.0.0.1:3000';
assert.match(origin, /^http:\/\/(localhost|127\.0\.0\.1):\d+$/);

async function checkPlanDialog(page, width, recipient, grantRequests) {
  const manage = page.getByRole('row').filter({hasText:'te•••@example.org'}).getByRole('button', {name:'Manage', exact:true});
  const plan = page.getByRole('dialog', {name:'Manage plan'});
  const submit = plan.getByRole('button', {name:'Confirm and grant access'});
  await manage.click();
  await plan.waitFor();
  await plan.and(page.locator(':focus-within')).waitFor();
  assert.ok(await submit.isDisabled(), 'A new grant needs confirmation');
  for (const colorScheme of ['light', 'dark']) {
    await page.emulateMedia({colorScheme});
    await page.screenshot({path:`${process.env.OWNER_QA_OUT || '/tmp'}/plan-${width}-${colorScheme}.png`, animations:'disabled'});
    assert.ok(await plan.evaluate(el => {
      const {left, top, right, bottom} = el.getBoundingClientRect();
      return left >= 0 && top >= 0 && right <= innerWidth && bottom <= innerHeight &&
        el.scrollWidth <= el.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth + 1;
    }), `Manage plan must fit at ${width}px in ${colorScheme}`);
  }
  await page.keyboard.press('Escape');
  await plan.waitFor({state:'hidden'});
  await manage.and(page.locator(':focus')).waitFor();
  assert.deepEqual(grantRequests, [], 'Dismissing Manage must not grant access');

  await page.emulateMedia({colorScheme:'light'});
  await manage.click();
  await plan.getByRole('radio', {name:'Platinum'}).check();
  await plan.getByRole('combobox', {name:'Duration'}).selectOption('7');
  const reason = 'Fictional support request';
  const audit = plan.getByRole('textbox', {name:'Reason for audit log'});
  const confirmation = plan.getByRole('checkbox');
  await audit.fill('Test');
  await confirmation.check();
  assert.ok(await submit.isDisabled(), 'The audit reason needs at least five characters');
  await confirmation.uncheck();
  await audit.fill(reason);
  assert.ok(await submit.isDisabled(), 'The audit reason alone must not authorize a grant');
  await confirmation.check();
  assert.ok(await submit.isEnabled());
  await submit.click();
  await plan.waitFor({state:'hidden'});
  await page.locator('.occ-success').waitFor();
  assert.deepEqual(grantRequests, [{action:'grant', userId:recipient, tier:'pro_plus', days:7, reason}]);
}

async function run(){
  const owner='11111111-1111-4111-8111-111111111111';
  const recipient='22222222-2222-4222-8222-222222222222';
  const exp=Math.floor(Date.now()/1000)+3600;
  const enc=x=>Buffer.from(JSON.stringify(x)).toString('base64url');
  const access_token=[enc({alg:'HS256',typ:'JWT'}),enc({sub:owner,aal:'aal2',role:'authenticated',exp}),'fixture'].join('.');
  const session={access_token,refresh_token:'fixture-only',token_type:'bearer',expires_in:3600,expires_at:exp,
    user:{id:owner,email:'owner@example.test',aud:'authenticated',role:'authenticated',created_at:'2026-01-01T00:00:00Z'}};
  const browser=await chromium.launch({...(process.env.OWNER_QA_CHROME?{executablePath:process.env.OWNER_QA_CHROME}:{}),headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  const layoutIssues=[];
  try{
    for(const width of [320,390,768,1024,1440]){
      const page=await browser.newPage({viewport:{width,height:900},serviceWorkers:'block'});
      const errors=[];
      const grantRequests=[];
      page.setDefaultTimeout(10000);
      await page.route('**/*', route => {
        const url = new URL(route.request().url());
        return url.origin === origin && !url.pathname.startsWith('/api/') ? route.continue() : route.abort();
      });
      page.on('pageerror',e=>errors.push(e.message));
      await page.addInitScript(({session})=>{
        localStorage.setItem('sb-example-auth-token',JSON.stringify(session));
      },{session});
      await page.route('**/auth/v1/**',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({user:session.user})}));
      await page.route('**/api/owner?**',route=>{
        const view=new URL(route.request().url()).searchParams.get('view');
        if(route.request().method()==='POST'){
          if(view==='grants')grantRequests.push(route.request().postDataJSON());
          return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({ok:true,id:'cccccccc-cccc-4ccc-8ccc-cccccccccccc'})});
        }
        const metrics=Object.fromEntries(['accounts','transactions','subscriptions','grants','pro','plus'].map((name,i)=>[name,{value:[42,300,12,3,9,3][i],status:'verified'}]));
        const item={id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',area:'support',title:'Follow up on billing issue',notes:'Illustrative only',status:'pending',priority:'medium',
          created_at:'2026-11-09T00:00:00Z',updated_at:'2026-11-09T00:00:00Z',updated_by:owner};
        const signupSeries={status:'verified',data:Array.from({length:12},(_,i)=>({
          week:new Date(Date.UTC(2026,7,17+i*7)).toISOString().slice(0,10),count:2+i
        }))};
        const daily=Array.from({length:30},(_,i)=>({day:new Date(Date.UTC(2026,9,11+i)).toISOString().slice(0,10),signups:i%4,activeUsers:3+(i%6),transactions:6+((i*7)%15)}));
        const kpis={status:'verified',data:{generatedAt:'2026-11-09T00:00:00Z',users:{total:42,verified:39,new7d:5,new30d:14,signedIn7d:20,signedIn30d:31},
          plans:{free:28,pro:11,proPlus:3,bySource:{store:4,manual:1,trial:8,referral:1}},trials:{started:20,active:8,ended:12,converted:3},
          activity:{transactions7d:70,transactions30d:300,activeUsers7d:15,activeUsers30d:26,usersWithAccounts:33},
          sources:[{source:'manual',count:180},{source:'notification',count:80},{source:'csv_import',count:40}],daily}};
        const body=['overview','analytics','billing'].includes(view)?{metrics,storeRecords:[],signupSeries,kpis}:
          view==='users'?{users:[
            {id:recipient,email:'test@example.org',verified:true,createdAt:'2026-10-09T00:00:00Z',lastSignIn:'2026-11-08T00:00:00Z',plan:'pro',planSource:'trial',planExpiresAt:'2026-12-01T00:00:00Z'},
            {id:'33333333-3333-4333-8333-333333333333',email:'fixture@'+'verylong'.repeat(7)+'.example.test',verified:false,createdAt:'2026-10-09T00:00:00Z',plan:'free',planSource:'none'}
          ],page:1,total:2,plans:'verified'}:
          view==='grants'?{grants:[]}:view==='security'?{events:[]}:
          view==='experience'?{status:'ready',settings:{
            seasonal_theme:{value:{mode:'off',theme:'christmas',startsOn:'',endsOn:'',holidays:['christmas','new_year','lunar_new_year','valentines','eid','halloween','diwali']},updatedAt:null},
            announcement:{value:{enabled:false,title:'',body:'',tone:'info',startsOn:'',endsOn:''},updatedAt:null},
            review_prompt:{value:{enabled:true,minDays:7,minActiveDays:5,minRecords:10,gapDays:120,maxPerYear:3},updatedAt:null},
            loading_screen:{value:{enabled:false,title:'',tagline:'',palette:'system',holiday:true,startsOn:'',endsOn:''},updatedAt:null}}}:
          view==='web_release'?{liveSha:'b'.repeat(40),liveArtwork:'missing',sha:'a'.repeat(40),preview:{status:'reported_ready',url:'https://movo-example-nasrinai-inc.vercel.app'},verification:{status:'running',runId:123}}:
          view==='stores'?{status:'ready',rows:[
            {id:'dddddddd-dddd-4ddd-8ddd-ddddddddddd1',platform:'apple',day:'2026-12-01',downloads:1520,rating:4.8,ratings:310,reviews:92,note:''},
            {id:'dddddddd-dddd-4ddd-8ddd-ddddddddddd2',platform:'google',day:'2026-12-01',downloads:12345678,rating:4.6,ratings:980,reviews:240,note:'Fictional '+ 'مراجعة'.repeat(20)},
            {id:'dddddddd-dddd-4ddd-8ddd-ddddddddddd3',platform:'apple',day:'2026-11-24',downloads:1380,rating:4.7,ratings:290,reviews:85,note:''},
            {id:'dddddddd-dddd-4ddd-8ddd-ddddddddddd4',platform:'google',day:'2026-11-24',downloads:3900,rating:4.6,ratings:930,reviews:228,note:''}]}:
          view==='branding'?{approved:[],drafts:[],dispatchReady:false}:view==='settings'?{items:[],status:'ready',dashboard:{status:'ready',settings:{owner_dashboard:{value:{cards:['kpis','activity','plans','signups','channels','stores'],landing:'overview',refreshMinutes:0},updatedAt:null}}}}:
          {items:view==='support'?[item]:[],server:'reachable',database:'reachable',status:'ready'};
        return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(body)});
      });
      await page.goto(new URL('/owner',origin).href,{waitUntil:'networkidle'});
      await page.getByRole('heading',{name:'Overview',exact:true}).waitFor({timeout:10000});
      assert.equal(await page.locator('.occ-stat').count(),4);
      assert.equal(await page.locator('.occ-trend-point').count(),12);
      assert.equal(await page.locator('path.occ-bar').count(),30);
      assert.equal(await page.locator('.occ-legend li').count(),3);
      await page.locator('rect.occ-hit').nth(29).hover();
      assert.ok((await page.locator('.occ-tooltip').innerText()).includes('Records'),'activity tooltip');
      await page.screenshot({path:(process.env.OWNER_QA_OUT||'/tmp')+'/occ-overview-'+width+'.png',fullPage:true});
      const overflow=await page.evaluate(()=>[document.documentElement.scrollWidth,innerWidth]);
      assert.ok(overflow[0]<=overflow[1]+1,'page overflow '+width+': '+overflow);
      if(await page.locator('.occ-mobile-toggle').isVisible())await page.locator('.occ-mobile-toggle').click();
      await page.getByRole('button',{name:/Users & Access/}).first().click();
      await page.getByRole('heading',{name:'Users & Access',exact:true}).waitFor();
      await page.getByText('te•••@example.org').first().waitFor({timeout:10000});
      assert.ok((await page.locator('.occ-table-scroll').innerText()).includes('te•••@example.org'));
      assert.ok((await page.locator('.occ-table-scroll').innerText()).includes('Free month'),'trial plan source');
      const directory = page.locator('.occ-table-scroll').first();
      assert.ok(await directory.evaluate(el => el.scrollWidth <= el.clientWidth + 1), 'User actions must fit at '+width);
      await checkPlanDialog(page, width, recipient, grantRequests);
      if(await page.locator('.occ-mobile-toggle').isVisible())await page.locator('.occ-mobile-toggle').click();
      await page.getByRole('button',{name:/Support Center/}).first().click();
      await page.getByRole('heading',{name:'Support Center',exact:true}).waitFor();
      await page.locator('.occ-work-item').first().waitFor({timeout:10000});
      assert.equal(await page.locator('.occ-work-item').count(),1);
      await page.getByRole('button',{name:'+ New item'}).click();
      await page.getByRole('textbox',{name:'Title'}).fill('Review import reconciliation');
      assert.equal(await page.getByRole('button',{name:'Create item'}).isEnabled(),true);
      const obstruction=await page.evaluate(()=>{
        const e=document.querySelector('.occ-work-board .occ-primary'),r=e?.getBoundingClientRect();
        if(!e||!r)return 'missing';
        if(r.top<0||r.bottom>innerHeight)return 'outside-view';
        const hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
        return e===hit||e.contains(hit)?null:(hit?.className||'unknown');
      });
      assert.equal(obstruction,null,'obstructed new-item button '+width);
      // App Experience: choose a holiday theme and see its preview; Downloads & Reviews; Owner Settings.
      if(await page.locator('.occ-mobile-toggle').isVisible())await page.locator('.occ-mobile-toggle').click();
      await page.getByRole('button',{name:/App Experience/}).first().click();
      await page.getByRole('heading',{name:'App Experience',exact:true}).waitFor();
      await page.getByRole('radio',{name:'Choose a theme'}).click();
      await page.locator('.occ-theme-option',{hasText:'Christmas'}).click();
      assert.equal(await page.locator('.occ-preview-wrap .occ-season-preview').first().getAttribute('data-season'),'christmas');
      const homePreview=page.locator('#owner-holiday-theme .occ-preview-wrap .occ-season-preview');
      assert.equal(await homePreview.locator('.season-decor, .home-glimmer').count(),0);
      assert.equal(await homePreview.locator('small').innerText(),'Good evening,');
      // Loading screen: switch it on, name it, pick colours and preview a holiday decoration.
      const splashCard=page.locator('.occ-studio-card',{has:page.getByRole('heading',{name:'Loading screen',exact:true})});
      await splashCard.getByLabel('Use a custom loading screen').check();
      await splashCard.getByLabel(/^Name line/).fill('MOVO Holidays');
      await splashCard.getByRole('radio',{name:/Midnight/}).click();
      await splashCard.locator('.occ-preview-select select').selectOption('christmas');
      assert.equal(await splashCard.locator('.occ-splash-preview').getAttribute('data-season'),'christmas');
      const preview=splashCard.locator('.occ-splash-preview');
      assert.equal(await preview.locator('strong').innerText(),'MOVO');
      assert.equal(await preview.locator('small').innerText(),'Merry Christmas');
      assert.equal(await preview.locator('svg').count(),1,'only the wallet is an SVG');
      assert.match(await preview.evaluate(el=>getComputedStyle(el,'::after').backgroundImage),/movo-christmas-full\.webp/,'full-screen Christmas artwork');
      await splashCard.locator('.occ-preview-select select').selectOption('none');
      assert.equal(await preview.locator('strong').innerText(),'MOVO Holidays','custom title restored outside Christmas');
      await splashCard.locator('.occ-preview-select select').selectOption('christmas');
      await splashCard.screenshot({path:(process.env.OWNER_QA_OUT||'/tmp')+'/occ-loading-'+width+'.png'});
      await splashCard.getByRole('button',{name:'Preview full screen'}).click();
      const dialog=page.getByRole('dialog',{name:'Loading screen preview'});
      const surface=dialog.locator('.movo-session-splash');
      await surface.waitFor();
      assert.deepEqual(await surface.boundingBox(),{x:0,y:0,width,height:900});
      const image=width>900?'seasons/christmas-wide.webp':width<=450?'movo-christmas-full-tall.webp':'movo-christmas-full.webp';
      assert.ok((await surface.evaluate(el=>getComputedStyle(el,'::after').backgroundImage)).includes(image));
      const art=await page.request.get(new URL('/'+image,page.url()).href);
      assert.equal(art.status(),200);
      assert.match(art.headers()['content-type'],/^image\/webp\b/);
      await dialog.getByRole('button',{name:'Dark',exact:true}).click();
      assert.equal(await surface.getAttribute('data-theme'),'dark');
      await page.screenshot({path:(process.env.OWNER_QA_OUT||'/tmp')+'/occ-startup-full-'+width+'.png',animations:'disabled'});
      await page.keyboard.press('Escape');
      await dialog.waitFor({state:'hidden'});
      assert.equal(await page.evaluate(()=>document.activeElement.textContent),'Preview full screen');
      await page.getByRole('link',{name:'Edit mascot hats'}).click();
      await page.getByLabel('Christmas hat on classic Aries').check();
      assert.equal(await page.locator('#owner-holiday-theme [data-christmas-bonnet]').count(),1);
      const release=page.getByRole('region',{name:'Web release'});
      await release.getByRole('button',{name:'Check release'}).click();
      await release.getByText('Differs from main').waitFor();
      await release.getByText('Missing on live site').waitFor();
      assert.equal(await release.getByRole('link',{name:'Open preview'}).getAttribute('href'),'https://movo-example-nasrinai-inc.vercel.app');
      assert.equal(await release.getByRole('link',{name:'Open verification run'}).getAttribute('href'),'https://github.com/nasrinaiv0/movo/actions/runs/123');
      await release.screenshot({path:(process.env.OWNER_QA_OUT||'/tmp')+'/occ-web-release-'+width+'.png'});
      await page.emulateMedia({colorScheme:'dark'});
      await release.screenshot({path:(process.env.OWNER_QA_OUT||'/tmp')+'/occ-web-release-dark-'+width+'.png',animations:'disabled'});
      await page.emulateMedia({colorScheme:'light'});
      await page.screenshot({path:(process.env.OWNER_QA_OUT||'/tmp')+'/occ-experience-'+width+'.png',fullPage:true});
      if(await page.locator('.occ-mobile-toggle').isVisible())await page.locator('.occ-mobile-toggle').click();
      await page.getByRole('button',{name:/Downloads & Reviews/}).first().click();
      await page.getByRole('heading',{name:'Downloads & Reviews',exact:true}).waitFor();
      await page.locator('.occ-store-tile').first().waitFor();
      assert.ok((await page.locator('.occ-store-summary').innerText()).includes('+140 vs last entry'),'store change since last entry');
      await page.screenshot({path:(process.env.OWNER_QA_OUT||'/tmp')+'/occ-stores-'+width+'.png',fullPage:true});
      if(await page.locator('.occ-mobile-toggle').isVisible())await page.locator('.occ-mobile-toggle').click();
      await page.getByRole('button',{name:/Owner Settings/}).first().click();
      await page.getByRole('heading',{name:'Console layout'}).waitFor();
      await page.screenshot({path:(process.env.OWNER_QA_OUT||'/tmp')+'/occ-settings-'+width+'.png',fullPage:true});
      const overflowAfter=await page.evaluate(()=>[document.documentElement.scrollWidth,innerWidth]);
      assert.ok(overflowAfter[0]<=overflowAfter[1]+1,'page overflow after studio '+width+': '+overflowAfter);
      assert.deepEqual(errors,[],'browser javascript errors');
      await page.screenshot({path:(process.env.OWNER_QA_OUT||'/tmp')+'/occ-'+width+'.png',fullPage:true});
      console.log('PASS '+width+'px: dashboard, Manage plan dialog and fixture grant, support form, holiday theme, loading screen, store figures, settings, no horizontal overflow or obstructed controls');
      // Visit all real navigation entries with synthetic API records in each scheme.
      const modules = await page.locator('.occ-nav-item').allTextContents();
      assert.equal(modules.length, 16);
      await page.emulateMedia({reducedMotion:'reduce'});
      for (const name of modules) {
        if(await page.locator('.occ-mobile-toggle').isVisible()) await page.locator('.occ-mobile-toggle').click();
        await page.getByRole('navigation',{name:'Owner modules'}).getByRole('button',{name,exact:true}).click();
        await page.getByRole('heading',{name,exact:true,level:1}).waitFor();
        await page.locator('.occ-page-meta').waitFor({state:'detached'});
        for (const colorScheme of ['light','dark']) {
          await page.emulateMedia({colorScheme});
          const scroll = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
          assert.ok(scroll<=1, name+' overflow at '+width+' in '+colorScheme+': '+scroll);
          if (['Overview','App Experience','Users & Access'].includes(name)) {
            const file = name.toLowerCase().replace(/[^a-z]+/g,'-');
            await page.screenshot({path:(process.env.OWNER_QA_OUT||'/tmp')+'/'+file+'-'+width+'-'+colorScheme+'.png'});
          }
        }
      }
      layoutIssues.push(...await checkOwnerLayout(page, width));
      assert.deepEqual(errors,[],'module errors at '+width);
      console.log('PASS '+width+'px: 16 modules, light and dark');
      await page.close();
    }
    assert.deepEqual(layoutIssues, [], 'Owner keyboard, targets, clipping or overflow');
  } finally{await browser.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
