'use strict';
const {chromium}=require('playwright'),fs=require('node:fs'),http=require('node:http'),path=require('node:path'),assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
(async()=>{
 const head=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
 assert.equal(head,process.env.MOVO_EXPECTED_HEAD);
 const out=process.env.QA_OUTPUT;fs.mkdirSync(out,{recursive:true});
 const server=http.createServer((req,res)=>{const name=req.url==='/'?'index.html':'qa.js';res.setHeader('Content-Type',name.endsWith('.js')?'application/javascript':'text/html');res.end(fs.readFileSync('/tmp/movo-ui-qa/'+name));});
 await new Promise(resolve=>server.listen(4189,'127.0.0.1',resolve));let browser;const results=[];
 try{
  browser=await chromium.launch({headless:true,args:['--no-sandbox']});
  for(const width of [320,390,768,1280]){
    const page=await browser.newPage({viewport:{width,height:960},reducedMotion:'reduce'});const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/*',r=>r.request().url().startsWith('http://127.0.0.1:4189/')?r.continue():r.abort());
    await page.goto('http://127.0.0.1:4189/');
    await page.getByRole('button',{name:'Check Android release version'}).click();
    await page.getByText('Version check passed · not release approval',{exact:true}).waitFor();
    assert.equal(await page.getByRole('button',{name:'Request build'}).count(),0);
    assert.deepEqual(await page.evaluate(()=>window.__brandingPreflight),{action:'branding_preflight'});
    assert.equal(await page.evaluate(()=>window.__brandingRequest),undefined);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'preflight horizontal overflow '+width);
    await page.screenshot({path:path.join(out,'owner-play-preflight-'+width+'.png'),fullPage:true});
    await page.getByRole('button',{name:/^aaaaaaaaaaaa/}).click();await page.getByRole('button',{name:'Approve this artwork'}).click();
    await page.getByRole('heading',{name:'Prepare build'}).waitFor();
    assert.equal(await page.getByRole('button',{name:'Request build'}).count(),0);
    await page.getByRole('button',{name:'Calculate release parameters'}).click();
    await page.getByText('Next Play versionCode:',{exact:false}).waitFor();
    const button=page.getByRole('button',{name:'Request build'});
    assert.equal(await button.isDisabled(),true);
    await page.getByRole('checkbox').check();
    assert.equal(await button.isEnabled(),true);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'horizontal overflow '+width);
    await page.screenshot({path:path.join(out,'owner-branding-'+width+'.png'),fullPage:true});
    await button.click();await page.getByText('Build requested.',{exact:false}).waitFor();
    assert.deepEqual(await page.evaluate(()=>window.__brandingRequest),{action:'branding_dispatch',sha:'a'.repeat(64),target:'android',source:'c'.repeat(40),versionCode:123,confirm:true});
    await page.getByRole('button',{name:'Use repository icon'}).click();
    assert.equal(await page.getByRole('button',{name:'Request build'}).count(),0);
    await page.getByRole('button',{name:'Calculate release parameters'}).click();
    await page.getByText('Repository default',{exact:true}).waitFor();
    await page.getByRole('checkbox').check();
    await page.screenshot({path:path.join(out,'owner-branding-default-'+width+'.png'),fullPage:true});
    await page.getByRole('button',{name:'Request build'}).click();
    await page.getByText('Build requested.',{exact:false}).waitFor();
    assert.deepEqual(await page.evaluate(()=>window.__brandingRequest),{action:'branding_dispatch',sha:'',target:'android',source:'c'.repeat(40),versionCode:123,confirm:true});
    assert.deepEqual(errors,[]);results.push({width,passed:true});await page.close();
  }
  fs.writeFileSync(path.join(out,'results.json'),JSON.stringify({head,fixture:true,results},null,2));
 }finally{if(browser)await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(e=>{console.error(e);process.exitCode=1;});
