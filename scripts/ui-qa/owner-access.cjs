'use strict';
// Run against a loopback build configured with https://example.supabase.co.
// Exercise the installed Supabase SDK. No requests reach a real identity provider.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const origin = process.env.OWNER_QA_URL || 'http://127.0.0.1:3000';
assert.match(origin, /^http:\/\/(localhost|127\.0\.0\.1):\d+$/);
const output = process.env.OWNER_QA_OUT || '/tmp';
const exp = Math.floor(Date.now() / 1000) + 3600;
const user = {
  id: '11111111-1111-4111-8111-111111111111', email: 'owner@example.test', role: 'authenticated',
  factors: [{ id: 'fixture-totp', status: 'verified', factor_type: 'totp' }],
};
const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
function session(aal) {
  return { access_token: [encode({ alg: 'HS256', typ: 'JWT' }), encode({ sub: user.id, aal, exp }), 'fixture'].join('.'),
    token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: 'fixture-only', user };
}
async function run() {
  const browser = await chromium.launch({ executablePath: process.env.OWNER_QA_CHROME, args: ['--disable-dev-shm-usage'] });
  try {
    for (const [width, height] of [[320,568], [390,844], [768,1024], [1280,800], [844,390]]) {
      for (const colorScheme of ['light', 'dark']) {
        const page = await browser.newPage({ viewport: { width, height }, colorScheme, serviceWorkers: 'block',
          reducedMotion: colorScheme === 'dark' ? 'reduce' : 'no-preference' });
        page.setDefaultTimeout(6500);
        const errors = [];
        let sends = 0;
        const calls = [];
        page.on('pageerror', error => errors.push(error.name));
        await page.route('**/*', route => {
          const req = route.request();
          const url = new URL(req.url());
          const reply = (json, status = 200) => route.fulfill({ status, json });
          if (url.origin === origin && url.pathname === '/api/owner' && req.method() === 'GET') {
            if (req.headers().authorization === 'Bearer ' + session('aal1').access_token) {
              calls.push('mfa'); return reply({ error: 'mfa_required' }, 403);
            }
            if (req.headers().authorization === 'Bearer ' + session('aal2').access_token) {
              calls.push('authorized'); return reply({ metrics: {} });
            }
          }
          if (url.origin === origin && req.method() === 'GET' && !url.pathname.startsWith('/api/')) return route.continue();
          if (url.origin === 'https://example.supabase.co') {
            switch (url.pathname) {
              case '/auth/v1/otp': sends++; return reply({});
              case '/auth/v1/verify': return reply(session('aal1'));
              case '/auth/v1/user': return reply(user);
              case '/auth/v1/factors/fixture-totp/challenge': return reply({ id: 'fixture-challenge', type: 'totp', expires_at: exp });
              case '/auth/v1/factors/fixture-totp/verify': return reply(session('aal2'));
              case '/auth/v1/logout': return route.fulfill({ status: 204 });
              default: break;
            }
          }
          errors.push('Unexpected request to ' + url.pathname);
          return route.abort();
        });
        async function capture(name) {
          const path = output + '/' + name + '-' + width + '-' + colorScheme + '.png';
          await page.screenshot({ path, animations: 'disabled', fullPage: name !== 'navigation' });
          assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), path + ' overflow');
        }
        await page.goto(origin + '/owner');
        await page.getByRole('heading', { name: 'Owner sign in' }).waitFor();
        await page.evaluate(() => document.fonts.ready);
        await capture('sign-in');
        assert.ok(await page.locator('.occ-guide').evaluate(svg => {
          const art = svg.getBoundingClientRect();
          const panel = svg.closest('.occ-illustration').getBoundingClientRect();
          return art.top >= panel.top - 1 && art.bottom <= panel.bottom + 1;
        }), 'Mascot must fit the sign-in illustration');
        const email = page.getByLabel('Email address');
        await email.fill(user.email);
        await email.press('Enter');
        const code = page.getByLabel('Email code', { exact: true });
        await code.waitFor();
        await capture('email');
        await code.fill('123 456');
        await code.press('Enter');
        const totp = page.getByLabel('Authenticator code');
        await totp.waitFor();
        assert.equal(await page.locator('.occ-layout').count(), 0);
        assert.equal(sends, 1);
        await capture('authenticator');
        await totp.fill('123456');
        await totp.press('Enter');
        await page.getByRole('heading', { name: 'Overview', exact: true }).waitFor();
        assert.deepEqual(calls, ['mfa', 'authorized']);
        if (width <= 960) {
          const menu = page.getByRole('button', { name: 'Toggle owner navigation' });
          await menu.click();
          await capture('navigation');
          await page.keyboard.press('Escape');
          await page.locator('.occ-drawer').waitFor({ state: 'hidden' });
          await page.waitForFunction(() => document.activeElement.classList.contains('occ-mobile-toggle'));
        }
        await page.getByRole('button', { name: 'Sign out' }).click();
        await email.waitFor();
        assert.deepEqual(errors, []);
        await page.close();
        console.log('PASS', width, height, colorScheme);
      }
    }
  } finally { await browser.close(); }
}
run().catch(err => { console.error(err); process.exitCode = 1; });
