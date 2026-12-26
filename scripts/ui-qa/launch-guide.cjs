'use strict';
// Loopback-only acceptance over the actual build. No real accounts or network services.
const { chromium } = require('playwright');
const axe = require('axe-core');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createMovoServer } = require('../serve-movo.cjs');
const { chapters, duration } = require('../../src/components/guideTimeline.json');
const dir = process.env.QA_OUTPUT || '/tmp/movo-guide-check';
const baseline = process.argv.includes('--baseline');
const buildDir = path.resolve(process.env.GUIDE_BUILD || 'build');
const server = createMovoServer({buildDir});
const sizes = [[320,568],[568,320],[375,812],[390,844],[430,932],[768,1024],[1024,768],[1280,800],[1440,900],[844,390],[360,960],[320,960]];
fs.mkdirSync(dir, {recursive:true});

async function checkAccountButtons(page, theme) {
  const buttons = await page.locator('.intro-signup, .intro-signin').evaluateAll(els => els.map(el => {
    const style = getComputedStyle(el), icons = el.querySelectorAll('svg');
    return {
      foreground: style.color, background: style.backgroundColor,
      icon: icons.length === 1 && getComputedStyle(icons[0]).color === style.color &&
        icons[0].getAttribute('aria-hidden') === 'true',
    };
  }));
  const black = 'rgb(0, 0, 0)', white = 'rgb(255, 255, 255)';
  const [primary, secondary] = theme === 'dark' ? [white, black] : [black, white];
  assert.deepEqual(buttons, [
    { foreground: secondary, background: primary, icon: true },
    { foreground: primary, background: secondary, icon: true },
  ]);
}

async function checkWelcomeMotion(page) {
  const video = page.locator('.intro-reel video');
  const still = page.locator('.intro-reel img');
  const stationary = async () => {
    await video.waitFor({state:'detached'});
    await still.evaluate(img => img.decode());
    assert(await still.isVisible());
  };
  await stationary();
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.locator('.intro-reel video[data-playing=true]').waitFor();
  assert(await video.evaluate(v => v.loop && v.playsInline && v.muted && !v.controls && !v.paused &&
    v.currentSrc.endsWith('/movo-welcome-v1.mp4') && getComputedStyle(v).opacity === '1'));
  assert.equal(await page.locator('.intro-art :is(button, a, [role=button], [tabindex])').count(), 0);
  assert(await page.locator('.movo-intro').evaluate(el => el.scrollWidth <= el.clientWidth + 1));
  const recording = await video.elementHandle();
  await recording.evaluate(v => { v.currentTime = v.duration - .2; });
  await page.waitForFunction(v => v.currentTime > .02 && v.currentTime < 2 && !v.paused, recording);
  await page.evaluate(() => document.documentElement.classList.add('ios-reduce-motion'));
  await stationary();
  await page.waitForFunction(v => !v.isConnected && !v.hasAttribute('src') && v.paused, recording);
  await recording.dispose();
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.evaluate(() => document.documentElement.classList.remove('ios-reduce-motion'));
  await stationary();
}

async function run() {
  await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
  const origin = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch({ executablePath: process.env.OWNER_QA_CHROME, args: ['--no-sandbox','--disable-dev-shm-usage'] });
  try {
    for (const [width,height] of sizes) for (const theme of ['light', 'dark']) {
      if (baseline && ![320,390,768,1280,844].includes(width)) continue;
      const page = await browser.newPage({ viewport:{width,height}, colorScheme:theme, reducedMotion:'reduce', serviceWorkers:'block' });
      const file = label => path.join(dir, width + 'x' + height + '-' + theme + '-' + label + '.png');
      const shot = label => page.screenshot({path:file(label)});
      console.log('CHECK',width,height,theme);
      const fits = async selector => {
        const bounds = await page.locator(selector).boundingBox();
        assert(bounds && bounds.x >= -1 && bounds.x + bounds.width <= width + 1 &&
          bounds.y >= -1 && bounds.y + bounds.height <= height + 1, selector + ' ' + JSON.stringify(bounds));
      };
      const checkControls = async () => {
        await page.evaluate(() => document.fonts.ready);
        await fits('.film-controls');
        const failures = await page.locator('.movo-film').evaluate(root => {
          const issues = [];
          for (const el of root.querySelectorAll('button, select, input')) {
            const rect = el.getBoundingClientRect();
            const label = el.getAttribute('aria-label') || el.textContent.trim();
            if (rect.height < 44 || rect.width < 44) issues.push([label, 'small', rect.width, rect.height]);
            if (!el.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2))) {
              issues.push([label, 'covered']);
            }
          }
          for (const label of root.querySelectorAll('.film-actions button span:not([hidden])')) {
            if (label.scrollWidth > label.clientWidth || label.offsetHeight > 1.7 * parseFloat(getComputedStyle(label).fontSize)) {
              issues.push([label.textContent, 'clipped or wrapped']);
            }
          }
          return issues;
        });
        assert.deepEqual(failures, []);
      };
      const accessibility = async mode => {
        if (width !== 390 && width !== 1280) return;
        if (!await page.evaluate(() => !!window.axe)) await page.evaluate(axe.source);
        const findings = await page.evaluate(async () => {
          const audit = await window.axe.run('.movo-film', {
            runOnly: {type:'tag', values:['wcag2a','wcag2aa','wcag21a','wcag21aa']},
          });
          return audit.violations.map(v => [v.id, v.nodes.map(n=>[n.target,n.failureSummary])]);
        });
        assert.deepEqual(findings,[],mode + ' axe ' + JSON.stringify(findings));
      };
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      page.setDefaultTimeout(6000);
      let hold = true;
      let missingArt = false;
      let missingFilm = false;
      await page.route('**/*', route => {
        const url = new URL(route.request().url());
        if (url.origin !== origin || url.pathname.startsWith('/api/')) return route.abort();
        if (hold && url.pathname.startsWith('/static/js/')) return route.abort();
        if (missingFilm && url.pathname.endsWith('.mp4')) return route.abort();
        if (missingArt && url.pathname.includes('movo-christmas')) return route.abort();
        return route.continue();
      });
      const seed = async(kind) => {
        await page.evaluate(({kind,theme}) => {
          const date = new Date();
          const today = [date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');
          localStorage.setItem('movo.preferences.v3',JSON.stringify({theme,accent:'purple'}));
          const v = {v:1, title:'MOVO',tagline:'Money Organizer & Visual Outflow',days:{},decor:{}};
          if(kind==='long') {
            v.title='X'.repeat(24);
            v.tagline='W'.repeat(80);
          }
          if(kind==='christmas'){
            v.tagline='Merry Christmas';
            v.days[today]='christmas';
            v.decor.christmas=[['circle',{cx:300,cy:15,r:12,fill:'#ff5663'}]];
          }
          if(kind==='shell') localStorage.removeItem('movo.splash.v1');
          else localStorage.setItem('movo.splash.v1',JSON.stringify(v));
        },{kind,theme});
        await page.reload({waitUntil:'load'});
        await page.locator('#movo-splash').waitFor();
      };
      await page.goto(origin);
      await seed('shell');
      await shot('shell');
      if (!baseline) {
        assert.equal(await page.locator('.mv-sk').innerText(),'');
        assert.equal(await page.locator('.mv-load-dots').isVisible(),false);
        assert.equal(await page.locator('#movo-splash').getAttribute('data-theme'),theme);
        assert.equal(await page.locator('.mv-sk').evaluate(e=>getComputedStyle(e).animationName),'none');
        await fits('.mv-sk-nav');
        await seed('long');
        await fits('.w');
        await fits('.s');
        assert(await page.locator('.w,.s').evaluateAll(els=>els.every(e=>e.scrollWidth<=e.clientWidth+1)));
        await page.emulateMedia({colorScheme: theme==='dark' ? 'light' : 'dark'});
      }
      await seed('brand');
      await shot('brand');
      if (!baseline) {
        assert.equal(await page.locator('#movo-splash').evaluate(e=>getComputedStyle(e).backgroundColor),
          theme==='dark'?'rgb(15, 15, 15)':'rgb(245, 245, 248)');
        assert.equal(await page.locator('.mv-load-dots').count(),0);
        assert.equal(await page.locator('.loading-mark').evaluate(mark=>{mark.getAnimations({subtree:true}).forEach(a=>{a.pause();a.currentTime=0;});return [...mark.querySelectorAll('.lm')].filter(e=>getComputedStyle(e).opacity==='1').map(e=>e.classList[1]).join();}),'lm-color');
        await fits('#movo-splash > svg:not(.movo-splash-decor)');
        if (width >= 768 && height >= 540) {
          const mark = await page.locator('#movo-splash > svg:not(.movo-splash-decor)').boundingBox();
          assert.ok(mark.width >= 128 && mark.width <= 224, 'Adaptive mark width ' + mark.width);
        }
        await page.emulateMedia({colorScheme:theme});
      }
      await seed('christmas');
      await page.locator('#movo-splash[data-season="christmas"]').waitFor();
      if (!baseline) {
        const suffix = width / height <= 0.5 ? '-tall.webp' : '.webp';
        const css = await page.locator('#movo-splash').evaluate(e=>getComputedStyle(e,'::after').backgroundImage);
        const campaign = width >= 768 && width > height ? 'seasons/christmas-wide.webp' : 'movo-christmas-full' + suffix;
        assert(css.endsWith(campaign + '")'));
        assert.equal(await page.locator('.mv-load-dots').isVisible(), false);
        await fits('#movo-splash > svg:not(.movo-splash-decor)');
        if (width >= 768 && height >= 540) {
          const mark = await page.locator('#movo-splash > svg:not(.movo-splash-decor)').boundingBox();
          assert.ok(mark.width >= 128 && mark.width <= 224, 'Adaptive mark width ' + mark.width);
        }
      }
      await shot('christmas');
      if (width===390) {
        missingArt=true;
        await seed('christmas');
        await shot('missing-art');
        assert.equal(await page.locator('.s').textContent(),'Merry Christmas');
        await fits('.s');
        missingArt=false;
      }
      hold=false;
      await page.evaluate(()=>{localStorage.clear();});
      await page.reload({waitUntil:'domcontentloaded'});
      const open = page.locator('.intro-play');
      await page.locator('#movo-splash').waitFor({state:'detached'});
      if (!baseline) {
        await page.locator('.film-start').waitFor();
        assert(await page.locator('video').evaluate(v => v.muted && v.paused && !v.autoplay));
        assert(await page.locator('.film-start span').evaluate(label => {
          const text = document.createRange();
          text.selectNodeContents(label);
          const button = label.parentElement.getBoundingClientRect(), ink = text.getBoundingClientRect();
          return ink.left - button.left >= 8 && button.right - ink.right >= 8;
        }), 'Get started needs room on both sides');
        await checkControls();
        await page.locator('.film-start').click();
        await open.waitFor();
        await fits('.intro-layout');
        await checkAccountButtons(page, theme);
        assert(await page.locator('.movo-intro button').evaluateAll(buttons =>
          buttons.every(b => b.offsetWidth >= 44 && b.offsetHeight >= 44)), 'Welcome touch targets');
        await shot('welcome');
        if ([320,390,1280].includes(width)) await checkWelcomeMotion(page);
      }
      await open.waitFor();
      await open.click();
      await page.locator('video').waitFor();
      await page.waitForFunction(() => document.querySelector('video')?.readyState>=2);
      if(!baseline) {
        assert(await page.locator('video').evaluate(v => v.paused && !v.autoplay && v.playsInline));
        assert.equal(await page.locator('.film-chapters option').count(),chapters.length);
        assert.equal(await page.locator('.film-screen').getAttribute('aria-busy'),'false');
        await fits('.film-header');
        await fits('.film-read');
        await fits('video');
        await fits('#film-caption');
        await checkControls();
        const panel = await page.locator('.film-controls').boundingBox();
        assert(panel.height <= 210, 'compact guide controls: ' + panel.height);
        assert(await page.locator('.film-time span').evaluateAll(times => times.length === 2 && times.every(t =>
          t.offsetHeight < 2 * parseFloat(getComputedStyle(t).fontSize))), 'timestamps must stay on one line');
        await accessibility('guide');
        assert(await page.locator('.movo-film').evaluate(d => d.scrollWidth <= d.clientWidth + 1));
        await page.locator('.film-read').focus();
        await page.keyboard.press('Tab');
        assert(await page.locator('.film-sound').evaluate(b=>b===document.activeElement));
        await page.keyboard.press('Shift+Tab');
        assert(await page.locator('.film-read').evaluate(b=>b===document.activeElement));
      }
      await shot('guide');
      if (!baseline) {
        const normal = await page.locator('video').boundingBox();
        if (width === 390) {
          const options = page.locator('.film-chapters select');
          await options.press('b');
          const budgets = chapters.findIndex(chapter => chapter.title === 'Budgets and limits');
          assert.equal(await options.inputValue(), String(budgets), 'chapter typeahead by title');
          await options.selectOption('0');
        }
        await page.locator('.film-speed select').selectOption('0.75');
        assert.equal(await page.locator('video').evaluate(v => v.playbackRate), 0.75);
        await page.locator('.film-size').click();
        await page.locator('.movo-film[data-expanded]').waitFor();
        await page.waitForFunction(w => document.querySelector('video').getBoundingClientRect().width > w, normal.width, { timeout: 2500 });
        await fits('video');
        await checkControls();
        const larger = await page.locator('video').boundingBox();
        assert(larger.width > normal.width, 'enlarging should increase the actual video width');
        await accessibility('expanded');
        await shot('expanded');
        await page.keyboard.press('Escape');
        await page.locator('.film-chapters select').waitFor();
        assert(await page.locator('.film-size').evaluate(el => el === document.activeElement));
      }
      await page.locator('.film-read').click();
      await shot('reader');
      if(!baseline) {
        await accessibility('steps');
        const list = page.locator('#film-steps');
        await fits('#film-steps');
        await fits('.film-read');
        assert(await list.locator('li button').first().evaluate(b=>b.offsetHeight>=44));
        assert.equal(await list.locator('[aria-current=step]').count(),1);
        const select = page.locator('.film-chapters select');
        for (const [n,chapter] of chapters.entries()) {
          await select.selectOption(String(n));
          assert.deepEqual(await list.locator('li span').allTextContents(),chapter.steps.map(s=>s.text));
        }
        await select.selectOption('10');
        const choice = chapters[10].steps[8];
        await list.locator('button').nth(8).click();
        assert.equal(await list.locator('[aria-current=step] span').textContent(),choice.text);
        await page.locator('.film-read').click();
        assert.equal(await page.locator('#film-caption').innerText(),choice.text);
        assert.equal(await page.locator('.film-speed select').inputValue(), '0.75');
        await checkControls();
        await page.waitForFunction(t => Math.abs(document.querySelector('video').currentTime - t)<.1,choice.at);
        if(width===390 || width===1280) {
          await page.locator('.film-sound').click();
          await page.locator('video').evaluate(v => { v.currentTime += 2; });
          await page.locator('.film-cue button').click();
          await page.waitForFunction(t => {
            const v = document.querySelector('video');
            return !v.paused && v.muted && v.playbackRate === 0.75 && v.currentTime >= t && v.currentTime < t + 1.5;
          }, choice.at);
          await page.locator('video').evaluate((v,t) => {v.currentTime=t-.3; return v.play();},duration);
          await page.locator('.film-finished').waitFor();
          await checkControls();
          await accessibility('completion');
          await shot('complete');
          await page.locator('.film-actions .primary-button').click();
          await page.waitForFunction(()=>document.querySelector('video').currentTime<3 && !document.querySelector('video').paused);
          await page.locator('.film-actions .primary-button').click();
        }

      }
      await page.keyboard.press('Escape');
      await open.waitFor();
      if (!baseline) {
        await page.waitForFunction(()=>document.activeElement?.matches('.intro-play'));
        if (width === 390 || width === 568) {
          await open.click();
          const recording = await page.locator('.movo-film video').elementHandle();
          await page.waitForFunction(video => video.readyState >= 2, recording);
          await page.locator('.film-size').click();
          await page.locator('.movo-film[data-expanded]').waitFor();
          await page.evaluate(() => history.back());
          await page.locator('.film-chapters select').waitFor();
          await page.evaluate(() => history.back());
          await open.waitFor();
          // Welcome remounts. Check focus after the initial restoration frame as well.
          await page.waitForFunction(() => document.activeElement?.matches('.intro-play'));
          await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
          assert(await open.evaluate(button => button === document.activeElement), 'Back must leave focus on the guide button');
          await page.waitForFunction(video => !video.isConnected && !video.hasAttribute('src') && video.paused, recording);
          await recording.dispose();
        }
        if ([320,390,768,844,1280].includes(width)) {
          missingFilm=true;
          await open.click();
          await page.locator('.film-screen [role=status]').waitFor();
          await page.locator('.film-chapters select').selectOption('11');
          await page.locator('#film-steps li button').nth(3).click();
          await fits('#film-steps');
          await fits('.film-screen .secondary-button');
          await shot('offline');
          await accessibility('offline');
          missingFilm=false;
          await page.locator('.film-screen .secondary-button').click();
          const target=chapters[11].steps[3];
          await page.waitForFunction(t => {
            const v=document.querySelector('video');
            return v && v.readyState>=2 && v.paused && Math.abs(v.currentTime-t)<.1;
          },target.at);
          assert.equal(await page.locator('#film-caption').textContent(),target.text);
          await shot('resumed');
          await page.locator('.film-header button:last-child').click();
          await open.waitFor();
          await page.waitForFunction(()=>document.activeElement?.matches('.intro-play'));
        }
      }
      if (!baseline && [320,390,568,768,1280].includes(width)) {
        // Exercise actual device language, large text preferences and interactive directional navigation.
        await page.evaluate(theme=>{
          localStorage.clear();
          localStorage.setItem('movo.preferences.device.v1',JSON.stringify({theme,language:'ar',fontSize:'largest'}));
        },theme);
        await page.reload({waitUntil:'domcontentloaded'});
        await page.locator('.movo-app[dir=rtl] .film-start').click();
        await page.locator('.movo-app[dir=rtl] .intro-play').click();
        await page.locator('video').waitFor();
        await page.waitForFunction(()=>document.querySelector('video').readyState>=2);
        await page.locator('.film-chapters select').selectOption('14');
        await checkControls();
        await shot('arabic-guide');
        if (height === 320) {
          // Short landscape must still fit with the longest instruction at maximum text size.
          const longest = chapters.flatMap(c => c.steps).reduce((a, b) => a.text.length > b.text.length ? a : b);
          await page.locator('video').evaluate((video, at) => { video.currentTime = at; }, longest.at);
          await page.waitForFunction(text => document.querySelector('#film-caption')?.textContent === text, longest.text);
          await checkControls();
          await shot('landscape-caption');
          await page.locator('video').evaluate(video => { video.currentTime = video.duration; });
          await page.locator('.film-finished').waitFor();
          await checkControls();
          assert.equal(await page.locator('.film-actions .primary-button svg').evaluate(el => getComputedStyle(el).fill), 'none');
          await shot('landscape-end');
          await page.locator('.film-chapters select').selectOption('14');
        }
        await page.locator('.film-read').click();
        assert(await page.locator('.movo-film').evaluate(d => d.scrollWidth <= d.clientWidth+1));
        assert.equal(await page.locator('#film-steps').getAttribute('dir'),'ltr');
        assert(await page.locator('#film-steps').evaluate(e=>e.scrollWidth<=e.clientWidth+1));
        await shot('arabic');
        await page.keyboard.press('Escape');
        await open.waitFor();
      }
      assert.deepEqual(errors,[]);
      await page.close();
      console.log('PASS',width,height,theme);
    }
  } finally { await browser.close(); }
}
run().catch(error=>{console.error(error);process.exitCode=1;}).finally(()=>{server.closeAllConnections();server.close();});
