'use strict';
// Run with Playwright Core and its Chromium binary. No backend or login.
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const {chromium}=require('playwright-core');
const output=process.env.MOVO_QA_DIR;
const html=fs.readFileSync('public/index.html','utf8').replaceAll('%PUBLIC_URL%','');
const sources=new Map([['/',html],['/splash.js',fs.readFileSync('public/splash.js','utf8')]]);
async function run(){
  if(output)fs.mkdirSync(output,{recursive:true});
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});
  try{
    const page=await browser.newPage({viewport:{width:390,height:844}});
    await page.route('**/*',route=>{
      const local=new URL(route.request().url());
      if(local.origin!=='http://127.0.0.1:8910'||!sources.has(local.pathname))return route.abort();
      return route.fulfill({contentType:local.pathname==='/'?'text/html':'text/javascript',body:sources.get(local.pathname)});
    });
    const colors=['rgb(0, 0, 0)','rgb(16, 168, 102)','rgb(188, 196, 206)'];
    let checked=0;
    for(const colorScheme of ['dark','light']){
      for(const reducedMotion of ['no-preference','reduce']){
        await page.emulateMedia({colorScheme,reducedMotion});
        await page.goto('http://127.0.0.1:8910/');
        const loader=page.locator('#movo-splash .loading-mark');
        await loader.waitFor({state:'visible'});
        assert.equal(await page.locator('nav, .mv-sk, .mv-sk-nav').count(),0);
        const bounds=await loader.boundingBox();
        assert.ok(Math.abs(bounds.x+bounds.width/2-195)<1&&Math.abs(bounds.y+bounds.height/2-422)<1);
        const states=[];
        for(const ms of [0,1750,1850,3650,5450]){
          const inks=await loader.evaluate((node,now)=>{
            for(const a of node.getAnimations({subtree:true})){a.pause();a.currentTime=now;}
            return [...node.querySelectorAll('path, circle')].map(p=>getComputedStyle(p).fill);
          },ms);
          assert.deepEqual([...new Set(inks)].sort(),colors);
          states.push(inks[0]);checked++;
          if(output&&reducedMotion==='no-preference'&&[0,1850,3650].includes(ms))
            await page.screenshot({path:path.join(output,'startup-'+colorScheme+'-'+ms+'.png')});
        }
        assert.equal(states[0],states[1]);
        assert.equal(states[0],states[4]);
        assert.equal(new Set(states).size,reducedMotion==='reduce'?1:3);
      }
    }
    console.log(checked+' logo samples passed at five elapsed times in light, dark and reduced motion.');
  }finally{await browser.close();}
}
run().catch(error=>{console.error(error);process.exitCode=1;});
