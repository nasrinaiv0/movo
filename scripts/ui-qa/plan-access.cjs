const {chromium}=require('playwright');
const assert=require('node:assert/strict'),fs=require('fs');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH || undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
 const results=[],errors=[],purchases=[];
 fs.mkdirSync('/tmp/movo-source-transfer',{recursive:true});
 try {
 for(const width of [320,390,430]) for(const theme of ['light','dark']){
  const page=await browser.newPage({viewport:{width,height:844}});
  page.on('request',req=>{
    if (req.method()==='POST' && new URL(req.url()).pathname.startsWith('/api/purchases/')) purchases.push(new URL(req.url()).pathname);
  });
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(theme=>localStorage.setItem('movo.preferences.device.v1',JSON.stringify({theme,language:'en'})),theme);
  await page.route('**/*',r=>r.request().url().startsWith('http://127.0.0.1:4174')?r.continue():r.abort());
  await page.goto('http://127.0.0.1:4174');
  await page.locator('.film-start').click();
  await page.getByRole('button',{name:'Skip',exact:true}).click();
  await page.locator('.setup-agreement-check input').check();
  await page.locator('.setup-agreement-accept').click();
  const sheet=page.locator('.plan-offer-sheet');await sheet.waitFor();
  assert.doesNotMatch(await sheet.innerText(),/1 month free|no automatic charge/i);
  assert.match(await sheet.locator('.plan-cta').innerText(),/Sign in to continue/i);
  await sheet.locator('.plan-tile.tier-pro').click();
  await page.waitForTimeout(600);
  assert.equal(await sheet.locator('.plan-tile[aria-checked=true] strong').innerText(),'Gold');
  await page.screenshot({path:'/tmp/movo-source-transfer/gold-'+width+'-'+theme+'.png'});
  const m=await sheet.evaluate(el=>{const b=el.querySelector('.plan-cta').getBoundingClientRect();return {pageOverflow:document.documentElement.scrollWidth>innerWidth,sheetOverflow:el.scrollWidth>el.clientWidth+1,signInVisible:b.top>=0&&b.bottom<=innerHeight};});
  assert.deepEqual(m,{pageOverflow:false,sheetOverflow:false,signInVisible:true});
  await sheet.getByRole('button',{name:'Close MOVO plans'}).click();
  await sheet.waitFor({state:'detached'});
  for(const name of ['Wallet','Transactions','Menu','Home']){
   await page.locator('.bottom-nav button[aria-label="'+name+'"]').click();
   if(name==='Wallet'){
    const filters=page.getByRole('group',{name:'Filter wallet accounts',exact:true});
    const banks=filters.getByRole('button',{name:'Banks',exact:true});
    await banks.waitFor();
    assert.equal(await banks.getAttribute('aria-pressed'),'false');
    await banks.click();
    await page.getByRole('heading',{name:'Bank Accounts',exact:true}).waitFor();
    assert.equal(await banks.getAttribute('aria-pressed'),'true');
    await filters.getByRole('button',{name:'All',exact:true}).click();
   }
   await page.waitForTimeout(500);
   const icons=await page.locator('main .screen-header :is(.round-button, .back-button)').evaluateAll(buttons=>{
    const probe=document.createElement('span');
    probe.style.color='var(--accent-ink)';
    document.querySelector('.movo-app').append(probe);
    const ink=getComputedStyle(probe).color;
    probe.remove();
    return buttons.map(button=>{
     const style=getComputedStyle(button), rect=button.getBoundingClientRect();
     return {label:button.ariaLabel,ink,color:getComputedStyle(button.querySelector('svg')).color,
      width:rect.width,height:rect.height,background:style.backgroundColor,image:style.backgroundImage,shadow:style.boxShadow};
    });
   });
   assert.ok(icons.length>0,name);
   for(const icon of icons){
    const which=JSON.stringify({name,width,theme,icon});
    assert.equal(icon.color,icon.ink,which);
    assert.equal(icon.background,'rgba(0, 0, 0, 0)',which);
    assert.equal(icon.image,'none',which);
    assert.equal(icon.shadow,'none',which);
    assert.ok(icon.width>=44 && icon.height>=44,which);
   }
   const overflow=await page.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth,wide:[...document.querySelectorAll('body *')].map(e=>({tag:e.tagName,cls:e.className,right:e.getBoundingClientRect().right,width:e.getBoundingClientRect().width})).filter(e=>e.right>innerWidth+1).slice(0,12)}));
   assert.equal(overflow.scroll>width,false,JSON.stringify({name,width,theme,overflow}));
  }
  await page.screenshot({path:'/tmp/movo-source-transfer/app-'+width+'-'+theme+'.png'});
  results.push({width,theme,...m});await page.close();
 }
 assert.deepEqual(purchases,[]);
 assert.deepEqual(errors,[]);fs.writeFileSync('/tmp/movo-source-transfer/plan-app-results.json',JSON.stringify({results,errors},null,2));
 console.log('PASS: 6 production-app width/theme cases; Gold tile, store-only trial policy, visible sign-in, dismissal, and four navigation buttons');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1)});
