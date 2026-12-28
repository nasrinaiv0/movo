'use strict';
// Browser acceptance using synthetic data. Requires Playwright and a running production web bundle.
// Injected segments exercise geometry deterministically; they do not certify a physical folding device.
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { LEGAL_ACCEPTANCE_DATE, LEGAL_VERSION } = require('../../src/lib/legalVersion.js');
const base = process.env.MOVO_COMPAT_BASE_URL || 'http://127.0.0.1:4195';
const output = process.env.MOVO_COMPAT_OUTPUT || '/tmp/movo-device-acceptance';
const account = '10000000-0000-4000-8000-000000000093';
const language = process.env.MOVO_COMPAT_LANGUAGE || 'en';
const fontSize = process.env.MOVO_COMPAT_FONT_SIZE || 'default';
assert.ok(['en', 'ar'].includes(language), 'This acceptance harness supports English and Arabic fixtures');
const translations = language === 'ar' ? require('../../src/i18n/locales/ar.json') : {};
const label = text => translations[text] || text;
const expectedBalance = new Intl.NumberFormat(language === 'ar' ? 'ar' : 'en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(87.91);

(async () => {
  fs.mkdirSync(output, { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.MOVO_CHROMIUM_EXECUTABLE || '/usr/bin/chromium', headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const results = [], errors = [];
  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce', serviceWorkers: 'block' });
    await context.route('**/*', route => route.request().url().startsWith(base + '/') ? route.continue() : route.abort());
    await context.addInitScript(({ id, language, fontSize, legalAccepted, legalAcceptedRevision }) => {
      if (localStorage.getItem('movo.finance.vault.initialized.v1')) return;
      localStorage.setItem('movo.preferences.scope.v1.guest', JSON.stringify({ version: 1, ownerId: null, stickers: [], prefs: { theme: 'light', language, fontSize, onboarded: true, tutorialSeen: true, planWelcomeSeen: true, logsSeenAt: new Date().toISOString(), legalAccepted, legalAcceptedRevision } }));
      localStorage.setItem('movo.local.accounts.v1', JSON.stringify([{ id, name: 'Synthetic adaptive cash', account_type: 'cash', opening_balance: 100.25, currency: 'PHP' }]));
    }, { id: account, language, fontSize, legalAccepted: LEGAL_ACCEPTANCE_DATE, legalAcceptedRevision: LEGAL_VERSION });
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    page.on('pageerror', error => errors.push(error.message));
    const record = async (step, capture = false) => {
      await page.waitForTimeout(180);
      // A rotation can switch the sheet between centered and bottom layouts.
      // Measure after WebKit/Chromium commit the new layout and entry transform.
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      await page.waitForFunction(() => [...document.querySelectorAll('[role=dialog]')].every(dialog =>
        !dialog.getAnimations().some(a => a.playState === 'running' && a.effect.getTiming().iterations !== Infinity)));
      const geometry = await page.evaluate(() => {
        const rect = element => { const r = element.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; };
        return { window: { width: innerWidth, height: innerHeight }, bodyWidth: document.documentElement.scrollWidth, view: document.querySelector('main')?.dataset.view,
          pane: document.querySelector('.layout-pane') ? rect(document.querySelector('.layout-pane')) : null,
          dialogs: [...document.querySelectorAll('[role=dialog]')].map(element => ({ ...rect(element), animation: getComputedStyle(element).animationName, sheet: element.classList.contains('sheet'), scrollWidth: element.scrollWidth, clientWidth: element.clientWidth })) };
      });
      const area = geometry.pane || { x: 0, y: 0, ...geometry.window };
      if (geometry.dialogs.some(d => d.scrollWidth > d.clientWidth + 1)) {
        const offenders = await page.getByRole('dialog').evaluateAll(dialogs => dialogs.flatMap(dialog => {
          const box = dialog.getBoundingClientRect();
          return [...dialog.querySelectorAll('*')].filter(el => { const r = el.getBoundingClientRect(); return r.width > 0 && (r.left < box.left - 1 || r.right > box.right + 1); })
            .slice(0, 20).map(el => ({ tag: el.tagName, class: el.getAttribute('class'), text: el.textContent.slice(0, 80), width: el.getBoundingClientRect().width }));
        }));
        fs.writeFileSync(path.join(output, 'failure.json'), JSON.stringify({ step, geometry, offenders }, null, 2));
        await page.screenshot({ path: path.join(output, 'failure.png') });
      }
      assert.ok(geometry.bodyWidth <= geometry.window.width + 1, `${step}: document overflow`);
      for (const dialog of geometry.dialogs) {
        if (dialog.sheet) assert.equal(dialog.animation, 'none', step + ': reduced motion must suppress sheet entrances across breakpoints');
        assert.ok(dialog.x >= area.x - 1 && dialog.y >= area.y - 1 && dialog.x + dialog.width <= area.x + area.width + 1 && dialog.y + dialog.height <= area.y + area.height + 1, `${step}: dialog outside safe pane: ${JSON.stringify({ dialog, area })}`);
        assert.ok(dialog.scrollWidth <= dialog.clientWidth + 1, `${step}: dialog content overflow`);
      }
      results.push({ step, ...geometry });
      if (capture) await page.screenshot({ path: path.join(output, step + '.png'), animations: 'disabled' });
      fs.writeFileSync(path.join(output, 'partial.json'), JSON.stringify(results, null, 2));
    };
    const setSegments = async segments => {
      await page.evaluate(value => { window.getWindowSegments = () => value; window.dispatchEvent(new Event('resize')); }, segments);
    };
    const dismissLogs = async () => { const done = page.locator('.rl-done'); if (await done.isVisible()) await done.click(); };
    await page.goto(base + '/', { waitUntil: 'networkidle' });
    await page.getByTitle(label('Wallet'), { exact: true }).first().click();
    await page.locator('main[data-view="Wallet"]').waitFor();
    await page.locator('main').getByRole('button', { name: label('Add Transaction'), exact: true }).click();
    const dialog = page.getByRole('dialog', { name: label('Add transaction'), exact: true });
    await dialog.getByLabel(label('Description'), { exact: true }).fill('Synthetic adaptive expense');
    await dialog.getByLabel(label('Account'), { exact: true }).selectOption(account);
    const pad = dialog.getByRole('group', { name: label('Amount keypad'), exact: true });
    for (const digit of ['1', '2', '.', '3', '4']) await pad.getByRole('button', { name: digit, exact: true }).click();
    // A nonzero reduced-motion duration combined with the default 'all' can leave
    // tablet padding on a phone-sized sheet for a frame during rotation.
    const transitionsPadding = await dialog.evaluate(element => {
      const style = getComputedStyle(element.closest('.sheet-backdrop'));
      const durations = style.transitionDuration.split(',').map(parseFloat);
      return style.transitionProperty.split(',').some((property, index) =>
        /^(all|padding(?:-.+)?)$/.test(property.trim()) && durations[index % durations.length] > 0);
    });
    assert.equal(transitionsPadding, false, 'Apply sheet clearance immediately on resize');
    for (const viewport of [{ width: 280, height: 653 }, { width: 344, height: 882 }, { width: 466, height: 678 }, { width: 674, height: 898 }, { width: 768, height: 1024 }, { width: 890, height: 626 }, { width: 1024, height: 768 }, { width: 674, height: 370 }]) {
      await page.setViewportSize(viewport);
      await record('draft-' + viewport.width + 'x' + viewport.height);
      assert.equal(await dialog.getByLabel(label('Description'), { exact: true }).inputValue(), 'Synthetic adaptive expense');
      assert.equal(await dialog.getByLabel(label('Account'), { exact: true }).inputValue(), account);
    }
    await page.setViewportSize({ width: 1060, height: 900 });
    await setSegments([{ left: 0, top: 0, width: 520, height: 900 }, { left: 540, top: 0, width: 520, height: 900 }]);
    await page.locator('.has-fold').waitFor();
    await record('vertical-hinge-draft', true);
    const controls = page.locator('nav.fold-nav');
    assert.equal(await controls.count(), 0, 'Equal halves keep the bottom bar');
    const draft = await dialog.boundingBox(), half = language === 'ar' ? 0 : 540;
    assert.ok(draft.x >= half && draft.x + draft.width <= half + 520, `The sheet crosses the hinge: ${JSON.stringify(draft)}`);
    assert.ok(await page.evaluate(() => [[.2, .3], [.2, .95], [.8, .3]].every(([x, y]) => document.elementFromPoint(innerWidth * x, innerHeight * y).closest('.sheet-backdrop'))), 'A dialog must block both halves');
    await setSegments([{ left: 0, top: 0, width: 500, height: 900 }, { left: 520, top: 0, width: 540, height: 900 }]);
    await record('larger-right-pane-draft', true);
    // Halves of different sizes are not a book, so one safe pane holds the page and the other the menu.
    assert.equal((await page.locator('.layout-pane').boundingBox()).x, 520);
    assert.equal(await controls.count(), 1);
    assert.equal(await controls.isVisible(), false, 'A dialog must block both panels');
    await page.setViewportSize({ width: 900, height: 720 });
    await setSegments([{ left: 0, top: 0, width: 900, height: 350 }, { left: 0, top: 370, width: 900, height: 350 }]);
    await record('tabletop-draft', true);
    const save = dialog.getByRole('button', { name: label('Save Expense'), exact: true });
    await save.scrollIntoViewIfNeeded();
    const saveBox = await save.boundingBox();
    assert.ok(saveBox.y >= 0 && saveBox.y + saveBox.height <= 350, 'Save is hidden by the tabletop fold');
    assert.equal(await dialog.getByLabel(label('Description'), { exact: true }).inputValue(), 'Synthetic adaptive expense');
    await save.click();
    await dialog.waitFor({ state: 'detached' });
    await dismissLogs();
    await page.getByTitle(label('Wallet'), { exact: true }).first().click();
    await page.waitForFunction(value => document.querySelector('main')?.textContent.includes(value), expectedBalance);
    await record('tabletop-saved-wallet', true);
    assert.equal((await controls.boundingBox()).y, 370);
    await controls.locator('[data-nav-target="NasrinAI"]').click();
    await page.locator('main[data-view="NasrinAI"]').waitFor();
    await record('tabletop-chat', true);
    assert.ok((await page.locator('.movo-ai-chat-header').boundingBox()).y >= -1);
    assert.equal(await page.locator('nav [data-nav-target]').count(), 5);
    const thread = await page.locator('.movo-ai-thread').boundingBox();
    const input = await page.locator('.movo-ai-composer').boundingBox();
    assert.ok(thread.x + thread.width <= input.x + 1 || input.x + input.width <= thread.x + 1, 'Tabletop input overlaps the thread');
    assert.ok(input.y + input.height <= 350, 'Tabletop input crosses the fold');
    await setSegments([{ left: 0, top: 0, width: 440, height: 720 }, { left: 460, top: 0, width: 440, height: 720 }]);
    // Folded like a book: a list and its record take one half each, the bar stays under the first and nothing crosses.
    await page.locator('.has-fold').waitFor();
    assert.equal(await page.locator('nav.fold-nav').count(), 0, 'A second menu fills the other half');
    const bookBar = page.locator('nav.bottom-nav');
    await bookBar.locator('[data-nav-target="Wallet"]').click();
    await page.locator('main[data-view="Wallet"]').waitFor();
    await page.locator('.detail-column > .account-hub-sheet').waitFor();
    const halves = await page.evaluate(() => Object.fromEntries([['list', 'main'], ['detail', '.detail-column'], ['bar', 'nav.bottom-nav']].map(([name, selector]) => {
      const { left, right } = document.querySelector(selector).getBoundingClientRect(); return [name, [left, right]];
    })));
    const first = language === 'ar' ? 460 : 0, second = language === 'ar' ? 0 : 460;
    for (const [name, half] of [['list', first], ['bar', first], ['detail', second]]) {
      const inside = await page.evaluate(([selector, half]) => [...document.querySelectorAll(selector)].filter(e => e.getClientRects().length).every(e => { const box = e.getBoundingClientRect(); return box.left >= half - 1 && box.right <= half + 441; }),
        [{ list: 'main .card, main button, main h1', bar: 'nav.bottom-nav', detail: '.detail-column .card, .detail-column button, .detail-column h2' }[name], half]);
      assert.ok(inside, `Folded like a book, the ${name} crosses the fold: ${JSON.stringify(halves)}`);
    }
    await record('book-wallet', true);
    await setSegments([]);
    await page.locator('.layout-pane').waitFor({ state: 'detached' });
    await page.setViewportSize({ width: 674, height: 898 });
    await page.locator('nav.bottom-nav [data-nav-target="NasrinAI"][aria-haspopup="dialog"]').click();
    await page.locator('.quick-add-option').filter({ hasText: 'NasrinAI' }).click();
    await page.locator('main[data-view="NasrinAI"]').waitFor();
    await record('expanded-chat', true);
    // Judge a settled bar: the glass of a browser that can draw it arrives shortly after the page.
    await page.locator('.movo-app:not([data-glass-engine]), nav.bottom-nav[data-glass-drawn]').first().waitFor({ state: 'attached', timeout: 15000 });
    const dockFrost = await page.evaluate(() => {
      const nav = document.querySelector('nav.bottom-nav');
      const bar = nav.getBoundingClientRect();
      const frost = document.querySelector('.bottom-fade');
      const box = frost.getBoundingClientRect();
      const css = getComputedStyle(frost);
      const targets = Array.from(nav.querySelectorAll('button'), el => el.getBoundingClientRect()).sort((a, b) => a.left - b.left);
      if (targets.length !== 5 || targets.some((r, i) => r.width < 44 || r.height < 44 ||
          r.left < bar.left || r.right > bar.right || (i && targets[i - 1].right > r.left + 1))) return false;
      const scrim = getComputedStyle(document.querySelector('.movo-ai-chat'), '::after');
      if (!scrim.backgroundImage.includes('rgba(') || scrim.backgroundImage.includes('rgb(')) return false;
      if (nav.hasAttribute('data-glass-drawn')) {
        // The bar's own glass frosts and bends the page, as in the iPhone app; a strip would only veil what it bends.
        const glass = nav.querySelector(':scope > canvas[data-lg-canvas]').getBoundingClientRect();
        return css.display === 'none' && glass.left <= bar.left && glass.right >= bar.right && glass.top <= bar.top && glass.bottom >= bar.bottom &&
          getComputedStyle(nav).backgroundColor.startsWith('rgba(') && getComputedStyle(nav).filter === 'none';
      }
      return box.width >= innerWidth - 1 && box.top <= bar.top && box.bottom >= innerHeight - 1 &&
        css.pointerEvents === 'none' && css.backdropFilter.includes('blur(') &&
        getComputedStyle(nav).backgroundColor.startsWith('rgba(') && getComputedStyle(nav).filter === 'none';
    });
    assert.ok(dockFrost, 'The navigation needs its own glass, or frost over the entire scrolling area behind and below it');
    assert.ok(await page.locator('.movo-ai-composer').evaluate(form => {
      const input = form.querySelector('textarea').getBoundingClientRect();
      const targets = Array.from(form.querySelectorAll('.movo-ai-circle'), el => el.getBoundingClientRect())
        .filter(r => r.width > 0).sort((a, b) => a.left - b.left);
      return targets.length >= 2 && targets.every((r, i) => r.top - 7 >= input.bottom &&
        (!i || targets[i - 1].right + 14 <= r.left));
    }), 'Chat hit areas intersect the input or another control');
    const opticalMap = page.locator('nav.bottom-nav #movo-lens feImage');
    await opticalMap.waitFor({ state: 'attached' });
    assert.ok(await opticalMap.evaluate(map => {
      const nav = map.closest('nav');
      return Number(map.getAttribute('width')) === nav.offsetWidth &&
        Number(map.getAttribute('height')) === nav.offsetHeight;
    }), 'Refraction must match the dock dimensions, including after resize');
    const optics = await page.locator('nav.bottom-nav').evaluate(nav => {
      const surface = getComputedStyle(nav);
      return { lens: surface.backdropFilter, surface: surface.backgroundColor,
        icons: [...nav.querySelectorAll('.nav-icon')].map(node => {
          const css = getComputedStyle(node);
          return css.opacity === '1' && css.filter === 'none' && !!node.querySelector('svg');
        }) };
    });
    assert.ok(!optics.lens.includes('blur(') && optics.icons.length === 5 && optics.icons.every(Boolean),
      'Keep the lens clear and render each vector icon at full opacity');
    assert.ok(Number(optics.surface.split(',').pop().replace(')', '')) < .1, 'A heavy tint obscures the dock');
    const composer = await page.locator('.movo-ai-composer').boundingBox();
    assert.ok(composer.width > 402 && composer.x >= 0 && composer.x + composer.width <= 674);
    // Simulate the plugin's advertised capability, never paint or fake the native controls.
    await page.evaluate(() => document.documentElement.classList.add('ios-interface', 'ios-right-rail', 'native-chrome'));
    await page.locator('.layout-right-rail').waitFor();
    for (const viewport of [{ width: 674, height: 898 }, { width: 844, height: 390 }]) {
      await page.setViewportSize(viewport);
      await record('right-rail-chat-' + viewport.width);
      const canvas = await page.locator('.app-shell').boundingBox();
      assert.ok(canvas.x === 0 && canvas.width === viewport.width, 'Canvas must reach both edges under the native menu');
      const compose = await page.locator('.movo-ai-composer').boundingBox();
      const threadBox = await page.locator('.movo-ai-thread').boundingBox();
      assert.ok(compose.x >= 0 && compose.x + compose.width <= viewport.width - 76);
      assert.ok(compose.y + compose.height <= viewport.height, 'Chat input extends off the visible screen');
      assert.ok(threadBox.y + threadBox.height <= compose.y || threadBox.x + threadBox.width <= compose.x ||
        compose.x + compose.width <= threadBox.x, 'Chat content extends behind the input');
    }
    // Opening a keyboard can shrink visualViewport without resizing the layout viewport.
    for (const [width, height, visible] of [[667, 375, 165], [390, 760, 310]]) {
      await page.setViewportSize({ width, height });
      await page.evaluate(h => {
        document.documentElement.classList.add('ios-vertical-bars');
        Object.defineProperty(window.visualViewport, 'height', { configurable: true, value: h });
        document.documentElement.style.setProperty('--ios-viewport-height', h + 'px');
        window.visualViewport.dispatchEvent(new Event('resize'));
      }, visible);
      await page.locator('.keyboard-compact').waitFor();
      await record('keyboard-chat-' + width, true);
      const compose = await page.locator('.movo-ai-composer').boundingBox();
      const prompt = await page.locator('.movo-ai-signin').boundingBox();
      assert.ok(compose.y >= 0 && compose.y + compose.height <= visible, 'Keyboard covers chat controls');
      assert.ok(prompt.y >= compose.y + compose.height || prompt.y + prompt.height <= compose.y,
        'Keyboard caused the sign-in prompt to overlap the chat controls');
    }
    await page.evaluate(() => {
      delete window.visualViewport.height;
      document.documentElement.classList.remove('ios-vertical-bars');
      document.documentElement.style.removeProperty('--ios-viewport-height');
      window.visualViewport.dispatchEvent(new Event('resize'));
    });
    // The rail and dock have different buttons. Resolve Home only after
    // React has applied the new pose and installed the replacement controls.
    await page.locator('.layout-right-rail').waitFor({ state: 'detached' });
    await page.locator('nav.bottom-nav [data-nav-target="Home"]').evaluate(el => el.click());
    await page.locator('main[data-view="Home"]').waitFor();
    assert.ok(await page.locator('.home-header .header-action-buttons').isHidden(), 'UIKit must replace Home actions');
    await page.setViewportSize({ width: 636, height: 860 });
    // Two halves of 318px are too narrow for the largest text, which gets the phone's single column.
    await page.locator(fontSize === 'largest' ? '.movo-app:not(.layout-expanded)' : '.layout-expanded').waitFor();
    const ranges = page.locator('.flow-ranges button');
    await ranges.first().waitFor();
    assert.ok(await ranges.evaluateAll(items => items.every(item => {
      const range = document.createRange();
      range.selectNodeContents(item);
      const text = range.getBoundingClientRect(), box = item.getBoundingClientRect();
      return text.left >= box.left - 1 && text.right <= box.right + 1 && box.height >= 44;
    })), 'Money Flow labels must fit their own touch targets');
    await page.setViewportSize({ width: 844, height: 390 });
    await page.evaluate(() => document.documentElement.classList.remove('native-chrome'));
    await record('right-rail-fallback', true);
    const side = await page.locator('.side-nav').boundingBox();
    const content = await page.locator('main').boundingBox();
    assert.ok(side.x >= 844 - 76 && content.x + content.width <= side.x);
    assert.ok(side.y > 0 && side.y + side.height < 390, 'The menu should float above the canvas');
    await page.evaluate(() => document.documentElement.classList.remove('ios-interface', 'ios-right-rail'));
    await page.setViewportSize({ width: 674, height: 898 });
    await page.locator('.bottom-nav').waitFor();
    await page.locator('[data-nav-target="Menu"]').first().click();
    await page.locator('.menu-hero').click();
    await page.setViewportSize({ width: 320, height: 690 });
    await record('cover-profile', true);
    const swatches = await page.locator('.accent-row button').evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect()));
    assert.ok(swatches.length && swatches.every(r => r.x >= 0 && r.right <= 320 && r.width >= 44));
    for (const viewport of [{ width: 390, height: 844 }, { width: 768, height: 1024 }, { width: 1024, height: 768 }, { width: 1440, height: 900 }]) {
      await page.setViewportSize(viewport);
      for (const name of ['Home', 'Wallet', 'Transactions', 'Menu']) {
        await page.getByTitle(label(name), { exact: true }).first().click();
        // With room for two panes Menu is the list, and the page beside it is one of its own.
        if (name === 'Menu' && viewport.width >= 768) {
          await page.locator('.list-column h1').filter({ hasText: label('Menu') }).waitFor();
          await page.locator('main[data-view="Profile"][data-preview]').waitFor();
          // Use a real click. The menu can be visible while the shell intercepts taps.
          const planning = page.locator('.list-column .menu-tile[data-guide="planning"]');
          await planning.evaluate(tile => tile.scrollIntoView({ block: 'center', behavior: 'instant' }));
          await planning.click();
          await page.locator('main[data-view="FinancialPlanning"]').waitFor();
          await record('planning-' + viewport.width, true);
          await page.locator('nav [data-nav-target="Menu"]:visible').first().click();
          await page.locator('main[data-view="Profile"][data-preview]').waitFor();
        } else await page.locator(`main[data-view="${name}"]`).waitFor();
        await record(name.toLowerCase() + '-' + viewport.width);
      }
    }
    await page.setViewportSize({ width: 390, height: 844 });
    // Until UIKit's own bar and Quick Add are ready, the web dock has their exact place and size.
    const phoneDock = page.locator('nav.bottom-nav');
    const center = phoneDock.locator('[data-nav-target="NasrinAI"]');
    await phoneDock.waitFor();
    assert.equal((await phoneDock.boundingBox()).height, 56, 'Keep web and Android bar sizing');
    await page.evaluate(() => {
      document.documentElement.classList.add('ios-interface');
      document.documentElement.style.setProperty('--ios-home-inset', '34px');
    });
    await center.click();
    const close = page.locator('.quick-add-toggle');
    await close.waitFor();
    await record('ios-quick-add', true);
    const bar = await phoneDock.boundingBox();
    const active = await phoneDock.locator('.nav-pill').boundingBox();
    const anchor = await center.boundingBox();
    const toggle = await close.boundingBox();
    assert.equal(bar.height, 54);
    assert.equal(bar.y + bar.height, 844 - 16, 'The glass must clear the Home indicator without the old double padding');
    assert.equal(bar.x, 16);
    assert.equal(390 - bar.x - bar.width, 16);
    assert.equal(active.height, 44);
    assert.equal(anchor.height, 46);
    assert.ok(Math.abs(toggle.y + toggle.height / 2 - anchor.y - anchor.height / 2) <= 1);
    for (const [inset, expectedGap, side] of [[21,16,16], [0,6,12], [54,36,16], [34,16,16]]) {
      await page.evaluate(value => {
        document.documentElement.style.setProperty('--ios-home-inset', value+'px');
        window.dispatchEvent(new Event('resize'));
      }, inset);
      const nav = await phoneDock.boundingBox();
      assert.equal(nav.y + nav.height, 844 - expectedGap);
      assert.equal(nav.x, side);
      const plus = await close.boundingBox();
      assert.ok(Math.abs(plus.y + plus.height / 2 - nav.y - nav.height / 2) <= 1);
    }
    await page.evaluate(() => document.documentElement.classList.add('native-chrome'));
    assert.equal(await phoneDock.isVisible(), false, 'Two docks overlap once the native bar is up');
    await close.click();
    await close.waitFor({ state: 'detached' });
    await page.evaluate(() => document.documentElement.style.removeProperty('--ios-home-inset'));
    await page.evaluate(() => document.documentElement.classList.remove('ios-interface', 'native-chrome'));
    // Native chrome mirrors the title and Back button, but cannot mirror a search input.
    await page.getByRole('button', { name: label('Settings'), exact: true }).first().click();
    const search = page.getByRole('searchbox', { name: label('Search settings') });
    await search.waitFor();
    await page.evaluate(() => document.documentElement.classList.add('ios-interface', 'native-chrome'));
    assert.ok(await search.isVisible(), 'Native Settings must retain search');
    assert.equal(await page.locator('.settings-toolbar .back-button').isVisible(), false);
    await search.fill(label('Theme'));
    await record('native-settings-search', true);
    await page.locator('.settings-group button.menu-row').filter({ hasText: label('Theme') }).first().click();
    await page.locator('main[data-view="Appearance"]').waitFor();
    await page.evaluate(() => document.documentElement.classList.remove('ios-interface', 'native-chrome'));
    await page.reload({ waitUntil: 'networkidle' });
    // The expense saved above is new since the last visit, so the summary opens once the launch screen has gone.
    await page.locator('.rl-done').click();
    await page.getByTitle(label('Wallet'), { exact: true }).first().click();
    await page.waitForFunction(value => document.querySelector('main')?.textContent.includes(value), expectedBalance);
    assert.deepEqual(errors, []);
    const result = { browser: await browser.version(), language, fontSize, syntheticDataOnly: true, externalRequestsBlocked: true, nativeDeviceAcceptance: false, segmentSource: 'injected browser segments API; real app hook and CSS', expectedExpense: 12.34, actualBalanceAfterResizeAndReload: 87.91, pageErrors: errors, results };
    fs.writeFileSync(path.join(output, 'results.json'), JSON.stringify(result, null, 2) + '\n');
    console.log(JSON.stringify({ checks: results.length, savedBalance: 87.91, output, nativeDeviceAcceptance: false }));
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
