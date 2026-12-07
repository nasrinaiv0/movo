'use strict';
const {chromium}=require('playwright');
const {AxeBuilder}=require('@axe-core/playwright');
const fs=require('node:fs'),http=require('node:http'),path=require('node:path'),assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const widths=[320,390,768,1280],themes=['light','dark'];
const states=['missing','stale','ready','expired-after-check','configuration-recovered','dispatch-expired'];
const staleMessage='Verify the full Play upload and reservation history again. Evidence must be less than 24 hours old.';
(async()=>{
 const head=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
 assert.equal(head,process.env.MOVO_EXPECTED_HEAD);
 const out=path.join(process.env.QA_OUTPUT,'play-preflight');fs.mkdirSync(out,{recursive:true});
 const server=http.createServer((req,res)=>{
   const name=new URL(req.url,'http://127.0.0.1').pathname;
   if(name!=='/'&&name!=='/qa.js'){res.writeHead(404);res.end();return;}
   res.setHeader('Content-Type',name==='/qa.js'?'application/javascript':'text/html');
   res.end(fs.readFileSync('/tmp/movo-ui-qa/'+(name==='/qa.js'?'qa.js':'index.html')));
 });
 await new Promise(r=>server.listen(4189,'127.0.0.1',r));
 let browser;const results=[],failures=[];
 try{
 browser=await chromium.launch({headless:true,args:['--no-sandbox']});
 for(const colorScheme of themes)for(const width of widths)for(const scenario of states){
   const context=await browser.newContext({viewport:{width,height:900},colorScheme,reducedMotion:'reduce'});
   const page=await context.newPage();page.setDefaultTimeout(8000);
   const errors=[];page.on('pageerror',e=>errors.push(e.message));
   try{
     await page.route('**/*',r=>r.request().url().startsWith('http://127.0.0.1:4189/')?r.continue():r.abort());
     const state=scenario==='configuration-recovered'?'missing':scenario==='dispatch-expired'?'ready':scenario;
     await page.goto('http://127.0.0.1:4189/?scenario='+state);
     const panel=page.getByRole('region',{name:'Google Play version preflight'});
     const check=panel.getByRole('button',{name:'Check Android release version'});
     const calculate=page.getByRole('button',{name:'Calculate release parameters'});
     const passed=panel.getByText('Version check passed · not release approval',{exact:true});
     const blocked=panel.getByRole('alert').getByText('Blocked',{exact:true});
     await check.focus();await page.keyboard.press('Tab');
     assert.equal(await page.evaluate(()=>document.activeElement.textContent.trim()),'Release environment settings');
     await page.keyboard.press('Shift+Tab');
     assert.equal(await check.evaluate(el=>el===document.activeElement),true);
     assert.equal(await check.evaluate(el=>getComputedStyle(el).outlineStyle),'solid');
     assert.ok(await check.evaluate(el=>el.getBoundingClientRect().height>=44));
     await page.keyboard.press('Enter');
     if(['missing','stale','configuration-recovered'].includes(scenario))await blocked.waitFor();else await passed.waitFor();
     await page.getByRole('button',{name:'Use repository icon'}).click();
     if(['missing','stale','configuration-recovered'].includes(scenario))assert.equal(await calculate.isDisabled(),true);
     if(scenario==='configuration-recovered'){
       await page.evaluate(()=>{window.__recover=true});
       await check.click();await passed.waitFor();assert.equal(await calculate.isEnabled(),true);
       assert.equal(await blocked.count(),0);
     }
     if(scenario==='expired-after-check'||scenario==='dispatch-expired'){
       if(scenario==='dispatch-expired'){
         await calculate.click();await page.getByRole('checkbox').check();
         assert.equal(await page.getByRole('button',{name:'Request build'}).isEnabled(),true);
       }
       await page.evaluate(()=>{window.__expire=true});
       if(scenario==='dispatch-expired')await page.getByRole('button',{name:'Request build'}).click();else await calculate.click();
       await panel.getByText(staleMessage,{exact:true}).waitFor();
       assert.equal(await passed.count(),0);
       assert.equal(await calculate.isDisabled(),true);
       assert.equal(await page.getByRole('button',{name:'Request build'}).count(),0);
     }
     assert.equal(await page.evaluate(()=>window.__brandingRequest||null),null);
     assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
     assert.equal(await page.evaluate(()=>getComputedStyle(document.querySelector('.occ-root')).colorScheme),colorScheme);
     const axe=await new AxeBuilder({page}).include('.occ-play-preflight').withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();
     assert.deepEqual(axe.violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>n.failureSummary)})),[]);
     assert.deepEqual(errors,[]);
     results.push({width,colorScheme,scenario,passed:true,axeViolations:0});
   }catch(error){
     results.push({width,colorScheme,scenario,passed:false,error:String(error.message),errors});
     failures.push(colorScheme+' '+width+' '+scenario+': '+error.message);
   }finally{
     await page.screenshot({path:path.join(out,scenario+'-'+colorScheme+'-'+width+'.png'),fullPage:true});
     await context.close();
     fs.writeFileSync(path.join(out,'results.json'),JSON.stringify({head,fixture:true,scope:'preflight region; automated WCAG checks only',results},null,2));
   }
 }
 console.log(JSON.stringify({head,total:results.length,passed:results.filter(r=>r.passed).length,failures},null,2));
 assert.equal(results.length,48);assert.deepEqual(failures,[]);
 }finally{if(browser)await browser.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1;});
