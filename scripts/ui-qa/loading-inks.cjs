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
    // Each logo owns its colours; the platinum one paints with its own gradients.
    const families={'lm-color':['rgb(11, 122, 84)','rgb(16, 168, 102)','rgb(61, 186, 120)'],
      'lm-mono':['rgb(138, 138, 138)','rgb(43, 43, 46)','rgb(85, 85, 89)'],
      'lm-platinum':['url("#mv-lm-dark")','url("#mv-lm-light")','url("#mv-lm-mid")']};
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
        for(const ms of [0,1500,2700,4000,4600,5399]){
          const logos=await loader.evaluate((node,now)=>{
            for(const a of node.getAnimations({subtree:true})){a.pause();a.currentTime=now;}
            return [...node.querySelectorAll('.lm')].map(g=>({name:g.classList[1],opacity:Number(getComputedStyle(g).opacity),
              fills:[...new Set([...g.querySelectorAll('path, circle')].map(p=>getComputedStyle(p).fill))].sort(),
              strokes:[...g.querySelectorAll('path, circle')].filter(p=>getComputedStyle(p).stroke!=='none').length}));
          },ms);
          for(const logo of logos){assert.deepEqual(logo.fills,families[logo.name]);assert.equal(logo.strokes,0);}
          // The topmost opaque logo is the one seen. Outside the fades nothing is part-transparent.
          if(ms!==5399){
            assert.ok(logos.every(logo=>logo.opacity===0||logo.opacity===1),JSON.stringify(logos));
            assert.equal(logos.filter(logo=>logo.opacity===1).length,1,'one logo at a time');
          }
          states.push(logos.filter(logo=>logo.opacity>0.5).pop().name);checked++;
          if(output&&reducedMotion==='no-preference'&&[0,2700,4600].includes(ms))
            await page.screenshot({path:path.join(output,'startup-'+colorScheme+'-'+ms+'.png')});
        }
        assert.deepEqual(states,reducedMotion==='reduce'?Array(6).fill('lm-color')
          :['lm-color','lm-color','lm-mono','lm-platinum','lm-platinum','lm-color']);
      }
    }
    console.log(checked+' logo samples passed at six elapsed times in light, dark and reduced motion.');
  }finally{await browser.close();}
}
run().catch(error=>{console.error(error);process.exitCode=1;});
