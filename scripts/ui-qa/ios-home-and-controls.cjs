'use strict';
// Build scripts/ui-qa/build.cjs with MOVO_UI_QA_ENTRY=galaxy first. Only the local fixture is allowed.
const assert = require('node:assert/strict');
const path = require('node:path');
const { webkit, chromium } = require('playwright');
const { PNG } = require('pngjs');

const dir = process.env.QA_DIR || '/tmp/movo-iphone-home';
const origin = 'http://127.0.0.1:4548';

async function fixturePage(browser, errors, width, height) {
  const page = await browser.newPage({
    viewport:{width,height}, deviceScaleFactor:2, hasTouch:true, isMobile:true, serviceWorkers:'block',
  });
  page.setDefaultTimeout(9000);
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', route => {
    const u = new URL(route.request().url());
    const file = u.pathname.slice(1) || 'index.html';
    if (u.origin !== origin || !/^(index\.html|qa\.js|[a-f0-9]+\.webp)$/.test(file)) return route.abort();
    return route.fulfill({ path:path.join(process.env.MOVO_FIXTURE || '/tmp/movo-ui-qa',file) });
  });
  return page;
}

async function inspect(browser, name) {
  const errors = [];
  for (const [width, safe, bar, query] of [
    [402, 59, 54, 'empty'], [375, 44, 54, 'plush&theme=light'],
    [320, 20, 54, 'font=largest'], [430, 62, 68, 'theme=light'], [390, 47, 54, 'compact'],
  ]) {
    const id = name + '-' + width;
    const page = await fixturePage(browser, errors, width, 844);
    await page.goto(origin + '/?controls=Home&sign=gemini&name=Jamie&' + query);
    await page.locator('.home-header').waitFor();
    await page.evaluate(({safe,bar}) => {
      for (const style of document.querySelectorAll('style')) {
        const css = style.textContent.replace(/env\(safe-area-inset-top[^)]*\)/g, safe + 'px');
        if (css !== style.textContent) style.textContent = css;
      }
      document.documentElement.classList.add('ios-interface','native-chrome','ios-control-glass');
      document.documentElement.style.setProperty('--native-top-height',bar + 'px');
      document.querySelector('.movo-app').classList.add('glass-on');
      document.querySelector('main').style.minHeight = '1850px';
    }, {safe,bar});
    // Exercise missing image masks with real WebKit paint rather than checking just an element's height.
    await page.addStyleTag({content:'.balance-card[style*="mask-image"] { mask-image: url("data:image/svg+xml,") !important; -webkit-mask-image: url("data:image/svg+xml,") !important; }'});
    const pause = () => page.waitForTimeout(350);
    await pause();
    const avatar = await page.locator('.home-header .gx-play,.home-header .plush-home-mascot').first().boundingBox();
    assert.ok(avatar.y >= safe - 1, id + ' mascot intrudes into the clock');
    const card = page.locator('.balance-card');
    if (query === 'compact') {
      assert.equal(await card.count(), 0);
      console.log('PASS',id,'intentional hidden balance preference');
      await page.close();
      continue;
    }
    const month = page.locator('.home-period-filter.in-notch');
    const check = async () => {
      const top = (await card.boundingBox()).y;
      assert.ok(top >= safe + bar, id + ' header covers the card');
      assert.equal(await month.getAttribute('data-under-header'), null);
      assert.equal(await month.evaluate(el => getComputedStyle(el).opacity), '1');
      const image = PNG.sync.read(await card.screenshot({scale:'css'}));
      let lit = 0;
      for (let y = 8; y < image.height - 8; y++) for (let x = 10; x < image.width / 2; x++) {
        const i = (y * image.width + x) * 4;
        if (image.data[i + 2] > 125 && image.data[i + 2] > image.data[i + 1] + 43) lit++;
      }
      assert.ok(lit > image.width * image.height * .13, id + ' balance background did not paint');
    };
    await check();
    await page.screenshot({path:path.join(dir,id + '.png'),scale:'css'});
    await page.evaluate(() => scrollTo(0,18));
    await pause();
    await check();
    await page.evaluate(() => scrollTo(0,110));
    await pause();
    assert.equal(await month.getAttribute('data-under-header'),'');
    await page.evaluate(() => scrollTo(0,0));
    await pause();
    await check();
    const eye = card.locator('.balance-label button');
    const previous = await card.locator('.balance-amount').textContent();
    await eye.tap();
    assert.notEqual(await card.locator('.balance-amount').textContent(), previous);
    await eye.tap();
    assert.equal(await card.locator('.balance-amount').textContent(), previous);
    await month.tap();
    await page.locator('[role="dialog"]').first().waitFor();
    console.log('PASS',id,'amount, privacy switch, month, scroll, header and painted card');
    await page.close();
  }
  assert.deepEqual(errors,[]);
}


// Acknowledge geometry only. A rendering check for UIKit still belongs on the iOS simulator.
async function testControls(browser, name) {
  const errors = [];
  const page = await fixturePage(browser, errors, 402, 874);
  await page.addInitScript(() => { window.ack = true; });
  const open = screen => page.goto(origin + '/?controls=' + screen + '&name=Jamie&empty&off&paused');
  const at = css => page.locator(css).first();
  async function show(css) {
    await at(css).evaluate(el => el.scrollIntoView({block:'center',behavior:'instant'}));
  }
  async function face(css, kind, props={}) {
    try {
      await page.waitForFunction(({css,kind,props}) => {
        const node = document.querySelector(css);
        if (!node?.hasAttribute('data-native-control') || getComputedStyle(node).opacity !== '0') return false;
        const rect = node.getBoundingClientRect();
        return window.mirror?.controls?.some(item => item.kind === kind &&
          ['x','y','width','height'].every(key => Math.abs(item[key] - rect[key]) < 1) &&
          Object.entries(props).every(([k,v]) => item[k] === v));
      }, {css,kind,props});
    } catch (error) {
      console.error(name,css,kind,props,await page.evaluate(() => window.mirror?.controls?.map(({kind,index,selected,fraction,disabled,x,y}) =>
        ({kind,index,selected,fraction,disabled,x,y}))));
      throw error;
    }
  }
  async function segment(css, index) {
    await face(css,'segments');
    await page.locator(css + ' > button').nth(index).tap();
    await face(css,'segments',{index});
  }
  await open('Home');
  await show('.flow-ranges');
  await segment('.flow-ranges',2);
  assert.equal(await at('.flow-ranges button[aria-pressed="true"]').textContent(),'Months');
  await open('Home&transaction=form');
  await face('.tx-close-compact','symbol');
  await face('.tx-top [aria-label="Scan a receipt"]','symbol');
  assert.equal(await page.locator('.flow-ranges[data-native-control]').count(),0);
  await segment('.tx-seg',1);
  await segment('.tx-seg',0);
  await at('.tx-top [aria-label="Scan a receipt"]').tap();
  await page.waitForFunction(() => window.scan);
  await at('.tx-close-compact').tap();
  await at('.tx-top').waitFor({state:'detached'});
  console.log('PASS',name,'Money Flow and transaction choices, receipt scanner and close');

  await open('Appearance');
  const platinum = '.nav-accent-options > button:first-child';
  await show(platinum);
  await face(platinum,'swatch',{swatch:'platinum'});
  await at(platinum).tap();
  await face(platinum,'swatch',{selected:true});
  const toggle = '.glass-head .toggle', effect = '.glass-fx-row .toggle';
  const clarity = '.glass-settings input[type="range"]';
  await show('.glass-settings');
  await face(toggle,'switch',{selected:true});
  await face(clarity,'slider',{fraction:0.55});
  await face('.depth-settings input[type="range"]','slider',{fraction:0.35});
  await at(toggle).tap();
  await face(toggle,'switch',{selected:false});
  await face(effect,'switch',{disabled:true});
  await face(clarity,'slider',{disabled:true});
  assert.equal(await at(clarity).isDisabled(),true);
  await at(toggle).tap();
  await face(clarity,'slider',{disabled:false});
  const box = await at(clarity).boundingBox();
  await page.touchscreen.tap(box.x + box.width * 0.76, box.y + box.height / 2);
  await page.waitForFunction(css => Number(document.querySelector(css).dataset.iosLevel) > 0.65, clarity);
  const fraction = Number(await at(clarity).getAttribute('data-ios-level'));
  await face(clarity,'slider',{fraction});
  await show('.hero-settings');
  await segment('.hero-tabs',1);
  await segment('.hero-tabs',0);
  await show('.text-settings');
  await face('input[aria-label="Scenery visibility"]','slider',{fraction:0.45});
  const sample = '.font-styles > button:nth-child(3)';
  await face(sample,'sample',{title:'Rounded'});
  await at(sample).tap();
  await face(sample,'sample',{selected:true});
  await face('input[aria-label="Text size"]','slider');
  console.log('PASS',name,'accent, switches, range interaction, header style and font');

  await open('Transactions');
  await face('.tx-period-filter','symbol');
  await at('.tx-period-filter select').selectOption('all');
  assert.equal(await at('.tx-period-filter select').inputValue(),'all');
  await open('TermsOfService');
  await segment('.legal-nav',1);
  await at('main[data-view="PrivacyPolicy"]').waitFor();
  await page.evaluate(() => window.finishMirror());
  assert.equal(await page.locator('[data-native-control]').count(),0);
  assert.equal(await at('.legal-nav').evaluate(el => getComputedStyle(el).opacity),'1');
  assert.deepEqual(errors,[]);
  console.log('PASS',name,'billing cycle, legal navigation and bridge cleanup');
  await page.close();
}

(async () => {
  for (const [engine,name,executablePath] of [[webkit,'webkit',process.env.OWNER_QA_WEBKIT],[chromium,'chrome',process.env.OWNER_QA_CHROME]]) {
    const browser = await engine.launch({executablePath});
    try {
      await inspect(browser, name);
      await testControls(browser, name);
    } finally { await browser.close(); }
  }
})().catch(error => { console.error(error); process.exitCode=1; });
