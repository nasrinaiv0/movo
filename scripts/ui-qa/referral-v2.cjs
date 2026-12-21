'use strict';
const {chromium}=require('playwright'),fs=require('node:fs'),http=require('node:http'),path=require('node:path'),assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
// Decode the actual painted pixels, including the logos and rounded modules.
// jsQR is already pinned by MOVO. The fixture uses a synthetic referral.
async function checkStoreCodes(page) {
  await page.addScriptTag({ path: require.resolve('jsqr') });
  const scan = async locator => {
    const png = await locator.screenshot({ animations: 'disabled' });
    return page.evaluate(async bytes => {
      const image = new Image();
      image.src = 'data:image/png;base64,' + bytes;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = image.width;
      canvas.height = image.height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(image, 0, 0);
      const { data, width, height } = ctx.getImageData(0, 0, canvas.width, canvas.height);
      return window.jsQR(data, width, height)?.data;
    }, png.toString('base64'));
  };
  const origin = new URL(page.url()).origin;
  for (const [index, platform] of ['ios', 'android'].entries()) {
    const trigger = page.locator('.referral-qr-code').nth(index);
    const expected = origin + '/api/download?platform=' + platform + '&ref=M78038';
    assert.equal(await scan(trigger.locator('> svg')), expected, platform + ' thumbnail');
    await trigger.click();
    const dialog = page.locator('.movo-qr-dialog[open]');
    assert.equal(await scan(dialog.locator('.movo-qr-dialog-content > svg')), expected, platform + ' enlarged');
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'detached' });
    assert.ok(await trigger.evaluate(node => document.activeElement === node));
  }
}

(async()=>{
 const head=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
 assert.equal(head,process.env.MOVO_EXPECTED_HEAD);
 const out=process.env.QA_OUTPUT;fs.mkdirSync(out,{recursive:true});
 const server=http.createServer((req,res)=>{const name=new URL(req.url,'http://localhost').pathname==='/'?'index.html':'qa.js';res.setHeader('Content-Type',name.endsWith('.js')?'application/javascript':'text/html');res.end(fs.readFileSync('/tmp/movo-ui-qa/'+name));});
 await new Promise(resolve=>server.listen(4189,'127.0.0.1',resolve));let browser;const results=[];
 try{
  browser=await chromium.launch({executablePath:process.env.MOVO_CHROMIUM_EXECUTABLE,headless:true,args:['--no-sandbox']});
  for(const width of [320,390,768,1280]){
   const page=await browser.newPage({viewport:{width,height:960},reducedMotion:'reduce'}),errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.route('**/*',r=>r.request().url().startsWith('http://127.0.0.1:4189/')?r.continue():r.abort());
   await page.goto('http://127.0.0.1:4189/');
   await page.getByRole('button',{name:'Redeem points',exact:true}).waitFor();
   assert.ok(await page.locator('.referral-stats small').evaluateAll(labels=>labels.every(el=>el.scrollWidth<=el.clientWidth+1&&el.scrollHeight<=el.clientHeight+1)),'statistics labels clipped '+width);
   assert.equal(await page.getByRole('button',{name:/^Use [0-9]+ points$/}).count(),0);
   await page.screenshot({path:path.join(out,'referrals-'+width+'.png')});
   await checkStoreCodes(page);
   await page.getByRole('button',{name:'Redeem points',exact:true}).click();
   assert.equal(await page.locator('.referral-v2-option').count(),3);
   await page.getByRole('button',{name:/Gold/}).waitFor();
   await page.getByRole('button',{name:/Platinum/}).waitFor();
   await page.getByRole('button',{name:/Withdraw/}).click();
   const submit=page.getByRole('button',{name:'Request withdrawal',exact:true});
   assert.equal(await submit.isDisabled(),true);
   await page.locator('input[type=file]').setInputFiles({name:'invalid.png',mimeType:'image/png',buffer:Buffer.from('not an image')});
   await page.getByText('Could not read a supported payment QR.',{exact:true}).waitFor();
   assert.equal(await submit.isDisabled(),true);
   const png=await page.locator('.fixture-qr canvas').evaluate(c=>c.toDataURL('image/png').split(',')[1]);
   await page.locator('input[type=file]').setInputFiles({name:'synthetic.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
   await page.getByText('Payment QR ready.',{exact:true}).waitFor();
   await page.getByText('synthetic.png',{exact:true}).waitFor();
   assert.equal(await submit.isEnabled(),true);
   // Same file can be selected again, without persisting or transmitting its filename.
   await page.locator('input[type=file]').setInputFiles({name:'synthetic.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
   await page.getByText('Payment QR ready.',{exact:true}).waitFor();
   await page.getByText('synthetic.png',{exact:true}).waitFor();
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'horizontal overflow '+width);
   await page.screenshot({path:path.join(out,'withdrawal-'+width+'.png')});
   await page.getByRole('button',{name:'Request withdrawal',exact:true}).click();
   await page.getByText('Withdrawal request submitted.',{exact:true}).waitFor();
   await page.getByText('Pending',{exact:true}).waitFor();
   await page.goto('http://127.0.0.1:4189/?owner=1');
   await page.getByRole('button',{name:'Review',exact:true}).click();
   await page.getByRole('button',{name:'Review payment QR'}).click();
   await page.locator('.occ-withdrawal-qr svg').waitFor();
   assert.equal(await page.getByRole('button',{name:'Approve request'}).isDisabled(),true);
   await page.screenshot({path:path.join(out,'owner-'+width+'.png')});
   await page.getByRole('checkbox').check();
   assert.equal(await page.getByRole('button',{name:'Approve request'}).isEnabled(),true);
   assert.deepEqual(errors,[]);results.push({width,passed:true});await page.close();
  }
  fs.writeFileSync(path.join(out,'results.json'),JSON.stringify({head,synthetic:true,results},null,2));
 }finally{if(browser)await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(e=>{console.error(e);process.exitCode=1;});
