// Runs only from owner-console.cjs with the same loopback build and synthetic responses.
const assert = require('node:assert/strict');
const path = require('node:path');

async function checkOwnerLayout(page, width) {
  const issues = [];
  const check = (pass, issue) => { if (!pass) issues.push(width + 'px ' + issue); };
  const measure = async (name, root) => {
    const measurements = await root.evaluate(element => {
      const problems = [];
      if (document.documentElement.scrollWidth > innerWidth + 1) problems.push('page overflow');
      for (const node of element.querySelectorAll('.occ-table-scroll,.occ-plan-body,.occ-store-figures b,.occ-work-item,.occ-segmented')) {
        if (node.scrollWidth > node.clientWidth + 1) problems.push(node.className + ' horizontal overflow ' + (node.scrollWidth - node.clientWidth));
      }
      for (const node of element.querySelectorAll('button,summary,a,input,textarea,select')) {
        const control = node.matches('input[type=checkbox],input[type=radio]') ? node.closest('label') : node;
        const {width:w, height:h} = control.getBoundingClientRect();
        if (!w && !h) continue;
        const minimum = node.matches('.occ-primary,.occ-danger') ? 48 : 44;
        if (w < 44 || h < minimum) problems.push((node.className || node.localName) + ' target ' + Math.round(w) + 'x' + Math.round(h));
        if (node.matches('select,textarea,input:not([type=checkbox],[type=radio])') && parseFloat(getComputedStyle(node).fontSize) < 16) {
          problems.push(node.localName + ' input below 16px');
        }
      }
      for (const node of element.querySelectorAll('.occ-store-figures span,.occ-delta,.occ-work-status,.occ-work-item small,td small')) {
        if (parseFloat(getComputedStyle(node).fontSize) < 12) problems.push((node.className || node.localName) + ' metadata below 12px');
      }
      return [...new Set(problems)];
    });
    for (const issue of measurements) check(false, name + ' ' + issue);
  };
  const capture = async name => {
    for (const colorScheme of ['light','dark']) {
      await page.emulateMedia({colorScheme});
      const filename = name + '-' + width + '-' + colorScheme + '.png';
      await page.screenshot({path:path.join(process.env.OWNER_QA_OUT || '/tmp', filename), animations:'disabled'});
    }
  };
  const menu = page.getByRole('button', {name:'Toggle owner navigation'});
  const jump = page.getByRole('searchbox', {name:'Jump to a module'});
  const main = page.getByRole('main');
  const open = async name => {
    if (await menu.isVisible()) await menu.click();
    await page.getByRole('navigation', {name:'Owner modules'}).getByRole('button', {name, exact:true}).click();
    await page.getByRole('heading', {name, exact:true, level:1}).waitFor();
    await page.locator('.occ-page-meta').waitFor({state:'detached'});
    check(await page.locator('h1').evaluate(el => document.activeElement === el), name + ' heading focus');
  };
  const target = async (locator, name) => {
    await locator.evaluate(el => el.scrollIntoView({block:'center',inline:'nearest'}));
    check(await locator.evaluate(el => {
      const {x,y,width:w,height:h} = el.getBoundingClientRect();
      return x >= -1 && x + w <= innerWidth + 1 && el.contains(document.elementFromPoint(x + w/2,y + h/2));
    }), name + ' obstructed');
  };
  await page.setViewportSize({width, height:width === 320 ? 568 : 844});
  await page.evaluate(() => { document.documentElement.dir = 'rtl'; document.documentElement.style.fontSize = '130%'; });
  await page.keyboard.press('/');
  await jump.waitFor();
  check(await jump.evaluate(el => document.activeElement === el), 'shortcut focus');
  if (await menu.isVisible()) {
    const drawer = page.getByRole('dialog', {name:'Owner navigation'});
    check(await drawer.evaluate(el => el.getBoundingClientRect().right >= innerWidth - 1), 'RTL drawer on wrong side');
    await measure('drawer',drawer);
    await jump.fill('support');
    await jump.press('Escape');
    assert.equal(await jump.inputValue(), '');
    assert.ok(await drawer.isVisible(), 'First Escape clears the search');
    await page.keyboard.press('Escape');
    await drawer.waitFor({state:'hidden'});
    await target(menu, 'navigation toggle');
    if (width === 390) {
      await menu.click();
      await jump.fill('support');
      await page.setViewportSize({width:1024,height:600});
      await menu.waitFor({state:'hidden'});
      check(await jump.evaluate(el => document.activeElement === el && el.value === 'support'), 'wide navigation focus');
      await page.setViewportSize({width,height:844});
      await menu.waitFor();
      check(await menu.evaluate(el => document.activeElement === el), 'compact navigation focus');
      await menu.click();
      await jump.fill('');
      await page.keyboard.press('Escape');
      await drawer.waitFor({state:'hidden'});
    }
  }
  await open('Analytics');
  const bars = page.locator('.occ-hit');
  check(await bars.and(page.locator('[tabindex="0"]')).count() === 1, '30-day chart tab order');
  await bars.first().focus();
  await page.keyboard.press('End');
  check(await bars.last().evaluate(el => document.activeElement === el), 'chart End key');
  await page.getByRole('button',{name:'Show table'}).click();
  await page.locator('.occ-activity').evaluate(el => el.scrollIntoView());
  await capture('activity-table');
  await measure('activity',main);

  await open('Users & Access');
  await measure('directory',main);
  await capture('directory-rtl');
  const manage = main.getByRole('button',{name:'Manage',exact:true});
  assert.ok(await manage.last().isDisabled(), 'Pending account must stay disabled');
  await target(manage.first(), 'Manage');
  await manage.first().click();
  const plan = page.getByRole('dialog',{name:'Manage plan'});
  const summary = plan.locator('summary');
  await summary.focus();
  await summary.press('Enter');
  await capture('plan-rtl');
  await measure('plan',plan);
  const reason = plan.getByRole('textbox');
  await reason.fill('Fictional review draft');
  for (const height of [310,165]) {
    await page.setViewportSize({width,height});
    await target(reason, 'short viewport reason at ' + height);
    await target(plan.getByRole('button',{name:'Cancel'}), 'short viewport Cancel at ' + height);
    assert.equal(await reason.inputValue(), 'Fictional review draft');
  }
  await page.keyboard.press('Escape');
  await plan.waitFor({state:'hidden'});
  await manage.first().and(page.locator(':focus')).waitFor();
  await page.setViewportSize({width,height:844});
  await open('Downloads & Reviews');
  await measure('stores',main);
  await open('Support Center');
  await measure('work queue',main);
  await open('App Experience');
  await measure('app experience',main);
  await open('App Branding');
  await measure('app branding',main);
  await open('Owner Settings');
  await measure('settings',main);
  console.log(width + 'px RTL 130%: ' + (issues.length ? issues.join(', ') : 'PASS'));
  return issues;
}

module.exports = {checkOwnerLayout};
