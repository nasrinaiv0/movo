'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),http=require('node:http'),path=require('node:path');
const {chromium}=require('playwright');
const port=Number(process.env.PORT),url='http://127.0.0.1:'+port,out=process.env.QA_OUTPUT;
const delay=ms=>new Promise(r=>setTimeout(r,ms));
async function request(route,headers={}){
 return new Promise((resolve,reject)=>{const q=http.get(url+route,{headers,timeout:3000},r=>{let body='';r.setEncoding('utf8');r.on('data',x=>body+=x);r.on('end',()=>resolve({status:r.statusCode,headers:r.headers,body}));});q.on('error',reject);q.on('timeout',()=>q.destroy(Error('timeout')));});
}
(async()=>{
 let ready=false;
 for(let i=0;i<150;i++){try{const r=await request('/');if(r.status===200&&r.body.includes('id="root"')){ready=true;break;}}catch{}await delay(1000);}
 assert.ok(ready,'real CRA dev server never became ready');
 const root=await request('/');const denied=await request('/',{Host:'untrusted.invalid'});
 assert.ok(denied.status>=400||/invalid host/i.test(denied.body),'untrusted Host accepted');
 const origin=await request('/',{Origin:'https://untrusted.invalid'});
 assert.notEqual(origin.headers['access-control-allow-origin'],'*');
 assert.notEqual(origin.headers['access-control-allow-origin'],'https://untrusted.invalid');
 const fallback=await request('/synthetic-local-route',{Accept:'text/html'});
 assert.equal(fallback.status,200);assert.ok(fallback.body.includes('id="root"'));
 const browser=await chromium.launch({headless:true});
 try{
  const page=await browser.newPage({viewport:{width:390,height:844}});const sockets=[];
  await page.route('**/*',r=>r.request().url().startsWith(url)||r.request().url().startsWith('data:')?r.continue():r.abort());
  page.on('websocket',ws=>{if(ws.url().startsWith('ws://127.0.0.1:'+port))ws.on('framereceived',()=>sockets.push(ws.url()));});
  await page.goto(url,{waitUntil:'domcontentloaded',timeout:120000});
  await page.waitForFunction(()=>document.querySelector('#root')?.innerText?.trim().length>0,{},{timeout:90000});
  for(let i=0;i<30&&!sockets.length;i++)await delay(1000);
  assert.ok(sockets.length,'HMR socket did not receive a frame');
  await page.screenshot({path:path.join(out,'dev-server-actual.png'),fullPage:true});
  fs.writeFileSync(path.join(out,'dev-server-results.json'),JSON.stringify({root:root.status,hostDenied:true,foreignOriginNotAllowed:true,spaFallback:true,hmrFrames:sockets.length,actualAppRendered:true},null,2)+'\n');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
