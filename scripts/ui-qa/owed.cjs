'use strict';
const {chromium}=require('playwright');
const fs=require('node:fs');
const path=require('node:path');
const http=require('node:http');
const assert=require('node:assert/strict');

// A synthetic two-page sample with no links, scripts or financial information.
function pdf(){
  const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Count 2 /Kids [3 0 R 4 0 R] >>'];
  for(const n of [5,6])objects.push('<< /Type /Page /Parent 2 0 R /Resources << /Font << /F 7 0 R >> >> /MediaBox [0 0 300 180] /Contents '+n+' 0 R >>');
  for(const n of [1,2]){
    const line='BT /F 14 Tf 24 110 Td (Sample receipt - page '+n+') Tj ET';
    objects.push('<< /Length '+line.length+' >>\nstream\n'+line+'\nendstream');
  }
  objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  let body='%PDF-1.4\n',xref='0000000000 65535 f \n';
  for(const [i,o] of objects.entries()){
    xref+=String(body.length).padStart(10,'0')+' 00000 n \n';
    body+=(i+1)+' 0 obj\n'+o+'\nendobj\n';
  }
  return Buffer.from(body+'xref\n0 8\n'+xref+'trailer\n<< /Size 8 /Root 1 0 R >>\nstartxref\n'+body.length+'\n%%EOF\n');
}
async function test(){
  const output=process.env.QA_OUTPUT||'/tmp/movo-owed-acceptance';
  fs.mkdirSync(output,{recursive:true});
  const server=http.createServer((req,res)=>{
    const name=path.basename(new URL(req.url,'http://127.0.0.1').pathname)||'index.html';
    const mime={'.js':'text/javascript','.mjs':'text/javascript','.html':'text/html','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml'};
    if(!/^[\w.-]+$/.test(name)||!mime[path.extname(name)]){res.writeHead(404);res.end();return;}
    const folder=name==='pdf.worker.min.mjs'?'public/ocr':'/tmp/movo-owed-qa';
    fs.readFile(path.join(folder,name),(err,data)=>{
      res.writeHead(err?404:200,{'Content-Type':mime[path.extname(name)]});res.end(err?'':data);
    });
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin='http://127.0.0.1:'+server.address().port;
  let browser;
  try{
    browser=await chromium.launch({executablePath:process.env.OWNER_QA_CHROME});
    for(const [width,height,lang,mode] of [[390,844,'en','light'],[320,690,'de','dark'],[380,800,'ar','dark'],[780,1024,'fil','light']]){
      const page=await browser.newPage({viewport:{width,height},hasTouch:true,reducedMotion:width===320?'reduce':'no-preference'});
      const errors=[];
      page.on('pageerror',err=>errors.push(err.message.slice(0,120)));
      await page.route('**/*',r=>r.request().url().startsWith(origin+'/')&&r.request().method()==='GET'?r.continue():r.abort());
      page.setDefaultTimeout(8500);
      const dial=page.locator('[role="dialog"]').last();
      const snap=async name=>{
        await page.waitForTimeout(380);
        const root=await dial.count()?dial:page.locator('.screen');
        const overflow=await root.evaluate(el=>el.scrollWidth-el.clientWidth);
        await page.screenshot({path:path.join(output,name+'-'+width+'.png')});
        assert(overflow<2,name+' overflow '+overflow);
      };
      const rendered=async n=>{
        const canvas=dial.locator('canvas[data-rendered="'+n+'"]');
        await canvas.waitFor();
        const pixels=await canvas.evaluate(el=>{
          const {data}=el.getContext('2d').getImageData(0,0,el.width,el.height);
          let count=0;
          for(let i=0;i<data.length;i+=4)if(data[i+3]>128&&data[i]<128)count++;
          return count;
        });
        assert(pixels>120,'No rendered text on PDF page '+n+' ('+pixels+' dark pixels)');
        return canvas.evaluate(el=>el.toDataURL());
      };
      const inputFile=async(file,root=dial)=>{
        const chooser=page.waitForEvent('filechooser');
        await root.locator('.owed-attach').click();
        await (await chooser).setFiles(file);
        await dial.locator('.tx-receipt.has-file').waitFor();
      };
      const view=await page.goto(origin+'/?lang='+lang+'&'+mode);
      assert(view.ok());
      const card=page.locator('.fp-loan-card').first();
      await card.waitFor();
      await card.scrollIntoViewIfNeeded();
      await snap('owed');
      await card.locator('.fp-loan-actions .primary-button').click();
      await dial.locator('input[type=number]').fill('1250');
      await snap('receive');
      await dial.locator('select').first().selectOption('amount_increased');
      await snap('increase');
      await dial.locator('select').first().selectOption('written_off');
      assert.equal(await dial.locator('input[type=file]').count(),0);
      await dial.locator('select').first().selectOption('collected');
      await inputFile({name:'sample.pdf',mimeType:'application/pdf',buffer:pdf()});
      await snap('received-file');
      await dial.locator('form button.primary-button').last().click();
      await dial.waitFor({state:'detached'});
      await card.locator('.owed-history').click();
      await dial.locator('.owed-file').waitFor();
      await snap('history');
      await dial.locator('.owed-file .owed-controls button').first().click();
      await dial.locator('.owed-preview .owed-controls').first().getByText('1 / 2').waitFor();
      const first=await rendered(1);
      await dial.locator('.owed-preview .owed-controls').first().locator('button').last().click();
      await dial.locator('.owed-preview').getByText('2 / 2').waitFor();
      assert((await rendered(2))!==first,'Next must render a different page');
      await snap('pdf');
      await dial.locator('.owed-preview .owed-controls').last().locator('button').click();
      const received=dial.locator('.owed-payment').first(),sent=dial.locator('.owed-payment').last();
      await inputFile({name:'sample-'+('2026-'.repeat(22))+'proof.pdf',mimeType:'application/pdf',buffer:pdf()},sent);
      await snap('historical-file');
      await sent.locator('.owed-controls button').last().click();
      await sent.locator('.owed-file').waitFor();
      await snap('both');
      assert.equal(await received.locator('.owed-file').count(),1);
      await sent.locator('.owed-controls button[aria-label]').first().click();
      await sent.locator('.owed-file .owed-controls').last().locator('button').last().click();
      await sent.locator('.owed-attach').waitFor();
      assert.equal(await sent.locator('.owed-file').count(),0);
      assert.equal(await received.locator('.owed-file').count(),1);
      await dial.locator('.sheet-close').click();
      await dial.waitFor({state:'detached'});
      await page.locator('.section-title button').last().click();
      await dial.locator('form input').first().fill('Example advance');
      await dial.locator('input[type=number]').fill('2400');
      await dial.locator('.owed-attach').scrollIntoViewIfNeeded();
      await snap('sent');
      await inputFile(path.resolve('src/assets/companion/atelier-aries-rest.webp'));
      await dial.locator('form button.primary-button').last().click();
      await dial.waitFor({state:'detached'});
      const advance=page.locator('.fp-loan-card').filter({hasText:'Example advance'});
      await advance.locator('.owed-history').click();
      await dial.locator('.owed-file .owed-controls button').first().click();
      await dial.locator('.owed-preview img').waitFor();
      assert(await dial.locator('.owed-preview img').evaluate(el=>el.naturalWidth>0));
      assert.deepEqual(errors,[]);
      await page.close();
      console.log('Passed',width,lang,mode);
    }
  }finally{await browser?.close();server.close();}
}
test().catch(e=>{console.error(e);process.exitCode=1;});
