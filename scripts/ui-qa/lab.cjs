'use strict';
// Run with an isolated webpack fixture built by MOVO_UI_QA_ENTRY=lab.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs');
const http=require('node:http');

async function test(){
  const output=process.env.QA_OUTPUT||'/tmp/movo-money-lab';
  fs.mkdirSync(output,{recursive:true});
  const server=http.createServer((req,res)=>{
    const file=path.basename(new URL(req.url,'http://127.0.0.1').pathname)||'index.html';
    const types={'.js':'text/javascript','.html':'text/html','.png':'image/png','.svg':'image/svg+xml','.webp':'image/webp'};
    if(!/^[\w.-]+$/.test(file)||!types[path.extname(file)]){res.writeHead(404);res.end();return;}
    fs.readFile(path.join('/tmp/movo-lab-qa',file),(err,bytes)=>{
      res.writeHead(err?404:200,{'Content-Type':types[path.extname(file)]});
      res.end(err?'':bytes);
    });
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin='http://127.0.0.1:'+server.address().port;
  let browser;
  try{
    browser=await chromium.launch({executablePath:process.env.OWNER_QA_CHROME,args:['--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
    for(const [width,height,lang,theme] of [[412,890,'en','light'],[320,640,'de','dark'],[380,800,'ar','dark'],[780,1024,'fil','light']]){
      const reduced=lang==='de';
      const page=await browser.newPage({viewport:{width,height},reducedMotion:reduced?'reduce':'no-preference',hasTouch:true});
      page.setDefaultTimeout(10000);
      const errors=[];
      page.on('pageerror',e=>errors.push(e.message.slice(0,140)));
      await page.route('**/*',r=>r.request().url().startsWith(origin+'/')&&r.request().method()==='GET'?r.continue():r.abort());
      const dialog=page.locator('.money-lab');
      const open=async area=>{
        await page.goto(origin+'/?area='+area+'&lang='+lang+'&'+theme);
        await dialog.waitFor();
        assert.equal(await page.locator('html').getAttribute('lang'),lang);
      };
      const snap=async name=>{
        await page.evaluate(()=>document.fonts.ready);
        await page.waitForTimeout(480);
        const widthDiff=await dialog.evaluate(e=>e.scrollWidth-e.clientWidth);
        assert.ok(widthDiff<2,name+' overflows horizontally at '+width);
        if(reduced)assert.equal(await page.locator('.companion-stage canvas').count(),0);
        await page.screenshot({path:path.join(output,name+'-'+width+'.png')});
      };
      await open('machine');
      const field=dialog.locator('.lab-grid input');
      await field.nth(5).fill('3800');
      await dialog.locator('.lab-hero').evaluate(e=>e.scrollIntoView({block:'start',behavior:'instant'}));
      await snap('time');
      await dialog.locator('.lab-segments button').last().click();
      assert.equal(await dialog.locator('.lab-hero input').getAttribute('max'),'3');
      await open('twin');
      await dialog.locator('button.primary-button').click();
      await dialog.locator('.lab-chart').waitFor();
      await snap('twin');
      await open('weather');
      await snap('cloud');
      await dialog.locator('select').first().selectOption('goals/done');
      await dialog.locator('.lab-rainbow').waitFor();
      await dialog.evaluate(e=>e.scrollTop=0);
      await snap('rainbow');
      assert.deepEqual(errors,[]);
      console.log('Passed',lang,width,theme);
      await page.close();
    }
  }finally{await browser?.close();server.close();}
}
test().catch(err=>{console.error(err);process.exitCode=1;});
