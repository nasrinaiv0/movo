// Browser acceptance of real app components against a loopback-only fixture.
const {chromium}=require('playwright');const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const head=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
assert.equal(head,process.env.MOVO_EXPECTED_HEAD||head);
function relativeLuminance(rgb) {
  const channels = rgb.match(/[\d.]+/g).slice(0, 3).map(value => Number(value) / 255);
  const [r, g, b] = channels.map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
  return r * 0.2126 + g * 0.7152 + b * 0.0722;
}
const dir=process.env.QA_OUTPUT||'/tmp/movo-bonnet-evidence';fs.mkdirSync(dir,{recursive:true});
(async()=>{const server=http.createServer((req,res)=>{const f=path.join('/tmp/movo-ui-qa',new URL(req.url,'http://localhost').pathname==='/'?'index.html':path.basename(req.url.split('?')[0]));fs.readFile(f,(e,d)=>{res.writeHead(e?404:200,{'Content-Type':{'.html':'text/html','.js':'text/javascript','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml'}[path.extname(f)]||'application/octet-stream'});res.end(e?'missing':d)})});await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;let browser;const evidence=[];
try{browser=await chromium.launch({headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});for(const width of [320,390,768,1280])for(const mode of ['light','dark']){
const page=await browser.newPage({viewport:{width,height:900},colorScheme:mode,reducedMotion:'reduce'});const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
await page.goto(origin+'/?mode='+mode);await page.locator('#gallery img').first().waitFor();await page.locator('#gallery img').evaluateAll(xs=>Promise.all(xs.map(x=>x.decode())));assert.equal(await page.locator('#gallery img').count(),36);assert.equal(await page.locator('#gallery [data-christmas-bonnet]').count(),42);assert.equal(await page.locator('.auth-zodiac-row [data-christmas-bonnet]').count(),14);await page.locator('#gallery').screenshot({path:dir+'/'+width+'-'+mode+'-gallery.png'});await page.locator('.auth-zodiac-row').screenshot({path:dir+'/'+width+'-'+mode+'-signin.png'});
await page.locator('#toggle').click();assert.equal(await page.locator('[data-christmas-bonnet]').count(),0);await page.locator('#toggle').click();await page.locator('#picker [data-plush-sign="gemini"]').click();assert.equal(await page.locator('#picker .plush-stage [data-christmas-bonnet]').count(),2);await page.getByRole('button',{name:'View plans',exact:true}).click();assert.equal(await page.locator('#picker output').textContent(),'locked');await page.locator('#picker').screenshot({path:dir+'/'+width+'-'+mode+'-picker.png'});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'gallery overflow');assert.deepEqual(errors,[]);
await page.goto(origin+'/?owner&mode='+mode);const card=page.locator('.occ-studio-card').first(),check=card.getByLabel('Christmas bonnets on mascots');await check.waitFor();
const [foreground,background]=await check.evaluate(input=>{
  const label=input.closest('label');
  return [getComputedStyle(label).color,getComputedStyle(label.closest('.occ-studio-card')).backgroundColor];
});
const luminosities=[relativeLuminance(foreground),relativeLuminance(background)];
assert.ok((Math.max(...luminosities)+0.05)/(Math.min(...luminosities)+0.05)>=4.5,'Bonnet switch text contrast');
assert.ok((await card.locator('.occ-bonnet-toggle').boundingBox()).height>=44,'Bonnet switch touch target');
assert.equal(await check.isChecked(),false);await check.check();assert.equal(await card.locator('[data-christmas-bonnet]').count(),1);assert.ok((await card.innerText()).includes('Preview: enabled. Save to apply.'));await card.screenshot({path:dir+'/'+width+'-'+mode+'-owner.png'});await card.getByRole('button',{name:'Save and publish'}).click();await page.waitForFunction(()=>window.lastSave?.value?.christmasBonnets===true);assert.equal(await check.isChecked(),true);await check.uncheck();await card.getByRole('button',{name:'Save and publish'}).click();await page.waitForFunction(()=>window.lastSave?.value?.christmasBonnets===false);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'owner overflow');assert.deepEqual(errors,[]);evidence.push({width,mode,portraits:36,hatCount:42,owner:'enable/disable saved',locked:'passed'});await page.close();}
fs.writeFileSync(dir+'/results.json',JSON.stringify({head,evidence},null,2));console.log('PASS',evidence.length,'profiles');}finally{await browser?.close();await new Promise(r=>server.close(r));}})().catch(e=>{console.error(e);process.exitCode=1});
