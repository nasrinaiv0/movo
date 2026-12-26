import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { createHash } from 'crypto';
import ReferralSheet, { clearReferralStatusCache } from './ReferralSheet';
import { nativePlatform } from '../lib/platform';

jest.mock('../lib/platform', () => ({
  apiUrl: path => path, appOrigin: () => 'https://movo.nasrinai.com', isNativeApp: () => false, nativePlatform: jest.fn(() => 'web'),
}));
jest.mock('@capgo/capacitor-app-attest', () => ({ AppAttest: {} }));

global.IS_REACT_ACT_ENVIRONMENT = true;
const session = { access_token: 'token', user: { id: 'u1' } };
const reply = (body, ok = true) => Promise.resolve({ ok, json: () => Promise.resolve(body) });
let calls;
const serve = routes => {
  calls = [];
  global.fetch = (url, init = {}) => {
    calls.push([url, init]);
    const route = routes[url];
    return typeof route === 'function' ? route(init) : route ? reply(route) : reply({ error: 'unknown' }, false);
  };
};
const flush = () => act(async () => { for (let i = 0; i < 5; i += 1) await Promise.resolve(); });
async function render(props) {
  const el = document.createElement('div'); document.body.appendChild(el);
  const root = createRoot(el);
  await act(async () => root.render(<ReferralSheet onClose={() => {}} {...props} />));
  await flush();
  return { el, cleanup: () => { act(() => root.unmount()); el.remove(); } };
}
const button = (el, name) => Array.from(el.querySelectorAll('button')).find(b => b.textContent.trim() === name);
const typeInto = (input, value) => act(() => {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
});
afterEach(() => { clearReferralStatusCache(); delete global.fetch; window.localStorage.clear(); nativePlatform.mockReturnValue('web'); });

test('shows the short code, the 10-friend progress and one download QR code per platform', async () => {
  serve({ '/api/referrals/status': { referralCode: 'M78038', pointsEnabled: false, canClaim: false } });
  const { el, cleanup } = await render({ session, entitlement: { referralCode: 'M78038', qualifiedReferrals: 3 } });
  expect(el.textContent).not.toContain('iPhone');
  expect(el.querySelector('.referral-code').textContent).toBe('M78038');
  // Referrals are counted in points now: the old "n of 10 friends subscribed" line is gone.
  expect(el.textContent).not.toMatch(/of 10 friends subscribed/);
  const qrs = Array.from(el.querySelectorAll('.referral-qr-code'));
  expect(qrs.map(q => q.getAttribute('aria-label'))).toEqual(['QR code to get MOVO on iOS', 'QR code to get MOVO on Android']);
  expect(qrs.every(q => q.querySelector('svg path'))).toBe(true);
  for (const qr of qrs) {
    expect(qr.querySelector('svg image').getAttribute('href')).toMatch(/^data:image\/svg\+xml,/);
  }
  expect(Array.from(el.querySelectorAll('.referral-qr figcaption')).map(f => f.textContent)).toEqual(['iOSApp Store', 'AndroidGoogle Play']);
  expect(calls.map(c => c[0])).toEqual(['/api/referrals/status']);
  // Points are switched off on the server and this account cannot add a code: neither is shown.
  expect(el.querySelector('.referral-stats')).toBeNull();
  expect(el.querySelector('#movo-redeem-code')).toBeNull();
  cleanup();
});

test('the two QR codes differ and carry the code', async () => {
  serve({ '/api/referrals/status': { referralCode: 'M78038' } });
  const { el, cleanup } = await render({ session, entitlement: {} });
  const [ios, android] = Array.from(el.querySelectorAll('.referral-qr-code svg')).map(svg => svg.innerHTML);
  expect(ios).not.toBe(android);
  expect(el.querySelector('.referral-code').textContent).toBe('M78038');
  cleanup();
});

test('store QR codes use the right offline marks, high contrast ink and four clear modules', async () => {
  serve({ '/api/referrals/status': { referralCode: 'M78038' } });
  const { el, cleanup } = await render({ session });
  try {
    const [ios, android] = el.querySelectorAll('.referral-qr-code > svg');
    // Fixed high-correction symbols for the two public download URLs with a fictional referral.
    const codes = [
      [ios, 53, '0f57f5957981edc66e8524c6624a01ebdbdf0b4278b13c78af397cf2db145278'],
      [android, 57, '1c9b207b2e8d1b5a9a2957f8faa0aa42f259f1d9355e040bc00d8eacbc3f7d68'],
    ];
    for (const [symbol, side, originalHash] of codes) {
      const logo = decodeURIComponent(symbol.querySelector('image').getAttribute('href'));
      const png = logo.match(/data:image\/png;base64,([\w+/=]+)/)?.[1];
      expect(png).toBeDefined();
      expect(createHash('sha256').update(Buffer.from(png, 'base64')).digest('hex')).toBe(originalHash);
      expect(symbol.getAttribute('viewBox')).toBe(`0 0 ${side} ${side}`);
      const [paper, ink] = symbol.querySelectorAll('path');
      expect(paper.getAttribute('fill')).toBe('#ffffff');
      expect(ink.getAttribute('d')).toMatch(/[qQ]/);
      const rgb = ink.getAttribute('fill').match(/[a-f\d]{2}/gi).map(hex => parseInt(hex, 16));
      const [r,g,b] = rgb.map(v => v <= 10 ? v / 3294.6 : ((v / 255 + 0.055) / 1.055) ** 2.4);
      expect(1.05 / (0.05 + 0.2126*r + 0.7152*g + 0.0722*b)).toBeGreaterThan(6);
    }
    expect(ios.querySelector('path+path').getAttribute('fill')).not.toBe(android.querySelector('path+path').getAttribute('fill'));
    expect(calls.map(c => c[0])).toEqual(['/api/referrals/status']);
  } finally { cleanup(); }
});

test('share sends the code with both download links', async () => {
  serve({ '/api/referrals/status': { referralCode: 'M78038', pointsEnabled: false } });
  const share = jest.fn(() => Promise.resolve());
  Object.defineProperty(navigator, 'share', { value: share, configurable: true });
  const { el, cleanup } = await render({ session, entitlement: { referralCode: 'M78038' } });
  await act(async () => { button(el, 'Share').click(); });
  const text = share.mock.calls[0][0].text;
  expect(text).toContain('M78038');
  expect(text).toContain('iOS: https://movo.nasrinai.com/api/download?platform=ios&ref=M78038');
  expect(text).not.toContain('iPhone');
  expect(text).toContain('Android: https://movo.nasrinai.com/api/download?platform=android&ref=M78038');
  delete navigator.share;
  cleanup();
});

test('a new account adds a friend’s code (prefilled from a download link) and sees the result', async () => {
  window.localStorage.setItem('movo.pendingReferral.v1', 'M12345');
  let claimed = false;
  serve({
    '/api/referrals/status': () => reply({ referralCode: 'M78038', pointsEnabled: true, points: 0, canClaim: !claimed }),
    '/api/referrals/claim': init => { claimed = JSON.parse(init.body).code === 'M12345'; return reply({ claimed }); },
  });
  const notify = jest.fn();
  const { el, cleanup } = await render({ session, entitlement: { referralCode: 'M78038' }, notify });
  const input = el.querySelector('#movo-redeem-code');
  expect(input.value).toBe('M12345');
  expect(el.querySelector('.referral-stats').textContent).toContain('Points');
  await act(async () => { button(el, 'Add').click(); });
  await flush();
  expect(el.textContent).toContain('Code added. Thanks for joining through a friend.');
  expect(notify).toHaveBeenCalled();
  expect(window.localStorage.getItem('movo.pendingReferral.v1')).toBeNull();
  expect(el.querySelector('#movo-redeem-code')).toBeNull();
  cleanup();
});

test('a refused code explains why, and invalid input cannot be sent', async () => {
  serve({
    '/api/referrals/status': { referralCode: 'M78038', pointsEnabled: false, canClaim: true },
    '/api/referrals/claim': () => reply({ error: 'own_referral_code' }, false),
  });
  const { el, cleanup } = await render({ session, entitlement: { referralCode: 'M78038' } });
  const input = el.querySelector('#movo-redeem-code');
  typeInto(input, 'mo1');
  expect(button(el, 'Add').disabled).toBe(true);
  typeInto(input, 'm78038');
  expect(input.value).toBe('M78038');
  await act(async () => { button(el, 'Add').click(); });
  await flush();
  expect(el.textContent).toContain('That is your own code. Share it with a friend instead.');
  cleanup();
});

test('signed out: download QR codes still show, with a sign-in prompt instead of a code', async () => {
  serve({});
  const onSignIn = jest.fn();
  const { el, cleanup } = await render({ session: null, onSignIn });
  expect(el.textContent).toContain('Sign in to get your referral code.');
  expect(el.querySelectorAll('.referral-qr-code svg')).toHaveLength(2);
  expect(el.querySelectorAll('.referral-qr-code svg image')).toHaveLength(2);
  expect(el.querySelector('.referral-code')).toBeNull();
  act(() => button(el, 'Sign in').click());
  expect(onSignIn).toHaveBeenCalled();
  expect(calls).toHaveLength(0);
  cleanup();
});

test('the download illustration pauses on backgrounding and stays out of the accessibility tree', async () => {
  serve({});
  const visibility = jest.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
  const { el, cleanup } = await render({ session: null });
  try {
    const art = el.querySelector('.referral-download .referral-sky');
    expect(art).not.toBeNull();
    expect(art.getAttribute('aria-hidden')).toBe('true');
    expect(art.classList.contains('is-paused')).toBe(true);
    visibility.mockReturnValue('visible');
    act(() => document.dispatchEvent(new Event('visibilitychange')));
    expect(art.classList.contains('is-paused')).toBe(false);
  } finally { cleanup(); visibility.mockRestore(); }
});

test.each([
  ['Gold', 'pro', 500], ['Platinum', 'pro_plus', 750],
])('%s: confirms the one-month cost, then refreshes access', async (label, tier, cost) => {
  serve({
    '/api/referrals/status': { referralCode: 'M78038', pointsEnabled: true, points: 800, canClaim: false },
    '/api/referrals/redeem': init => {
      expect(JSON.parse(init.body)).toMatchObject({ months: 1, tier, requestId: expect.any(String) });
      return reply({ redeemedMonths: 1, tier, startsAt: '2026-11-16T00:00:00Z', expiresAt: '2026-12-16T00:00:00Z', points: 800 - cost });
    },
  });
  const confirm = jest.spyOn(window, 'confirm').mockImplementation(() => true);
  const onPlanChanged = jest.fn();
  const { el, cleanup } = await render({ session, onPlanChanged });
  expect(button(el, 'Redeem points')).toBeDefined();
  expect(el.textContent).not.toContain(`Use ${cost} points`);
  await act(async () => { button(el,'Redeem points').click(); });
  await flush();
  expect(el.textContent).toContain(`${cost} points = 1 month of ${label}`);
  const option=()=>Array.from(el.querySelectorAll('.referral-v2-option')).find(b=>b.textContent.includes(label));
  await act(async () => { option().click(); });
  expect(confirm).toHaveBeenCalled();
  expect(onPlanChanged).toHaveBeenCalled();
  expect(el.textContent).toContain(`1 month of ${label} added. It runs from`);
  expect(option().disabled).toBe(true);
  confirm.mockRestore();
  cleanup();
});

test('cost thresholds, cancellation, and active store access prevent incorrect spending', async () => {
  serve({ '/api/referrals/status': { referralCode: 'M78038', pointsEnabled: true, points: 749 } });
  const { el, cleanup } = await render({ session });
  await act(async()=>button(el,'Redeem points').click());
  await flush();
  const options=()=>Array.from(el.querySelectorAll('.referral-v2-option'));
  expect(options()[0].disabled).toBe(false);
  expect(options()[1].disabled).toBe(true);
  const confirm = jest.spyOn(window, 'confirm').mockImplementation(() => false);
  await act(async () => { options()[0].click(); });
  expect(calls.some(([url]) => url === '/api/referrals/redeem')).toBe(false);
  confirm.mockRestore();
  cleanup();

  serve({ '/api/referrals/status': { pointsEnabled: true, points: 1000, storePlanActive: true } });
  const active = await render({ session });
  await act(async()=>button(active.el,'Redeem points').click());
  await flush();
  expect(active.el.querySelector('.referral-v2-option').disabled).toBe(true);
  expect(active.el.textContent).toContain('You can use points after your current store subscription ends.');
  active.cleanup();
});

test('the iOS app displays points without a direct reward unlock', async () => {
  nativePlatform.mockReturnValue('ios');
  serve({ '/api/referrals/status': { pointsEnabled: true, points: 1000 } });
  const { el, cleanup } = await render({ session });
  expect(el.querySelector('.referral-stats').textContent).toContain('1,000');
  expect(button(el, 'Use 500 points')).toBeUndefined();
  expect(button(el, 'Use 750 points')).toBeUndefined();
  await act(async()=>button(el,'Redeem points').click());
  await flush();
  expect(Array.from(el.querySelectorAll('.referral-v2-option')).every(b=>b.disabled)).toBe(true);
  cleanup();
});

test('an existing member can add a referral code once and see the new balance immediately', async () => {
  const code = 'MOVO-ABCD2345EFGH6723';
  serve({
    '/api/referrals/status': { pointsEnabled: true, rewardCodesEnabled: true, points: 10, canClaim: false },
    '/api/referrals/reward-code': init => {
      expect(JSON.parse(init.body)).toEqual({ code });
      return reply({ points: 60, pointsAdded: 50, alreadyClaimed: false });
    },
  });
  const { el, cleanup } = await render({ session });
  expect(el.querySelector('#movo-redeem-code')).toBeNull();
  const field = el.querySelector('#movo-reward-code');
  const add = button(el, 'Add');
  expect(add.disabled).toBe(true);
  typeInto(field, code.toLowerCase());
  await act(async () => add.click());
  expect(el.querySelector('.referral-reward-feedback').textContent).toBe('+50 points added');
  expect(el.querySelector('.referral-stats strong').textContent).toBe('60');
  expect(el.querySelector('#movo-reward-code')).toBeNull();
  expect(el.textContent).not.toContain('Rewards code');
  cleanup();
});

test('native iOS leaves rewards code entry hidden', async () => {
  nativePlatform.mockReturnValue('ios');
  serve({ '/api/referrals/status': { pointsEnabled: true, rewardCodesEnabled: true, points: 10 } });
  const { el, cleanup } = await render({ session });
  expect(el.querySelector('#movo-reward-code')).toBeNull();
  cleanup();
});

test('disabled production switches explain unavailability instead of silently hiding points',async()=>{
  serve({'/api/referrals/status':{pointsEnabled:false,canClaim:false}});
  const {el,cleanup}=await render({session});
  expect(el.textContent).toContain('Referral points are temporarily unavailable.');
  expect(button(el,'Redeem points')).toBeUndefined();
  cleanup();
});
test('single input handles both invite and campaign code formats',async()=>{
  serve({'/api/referrals/status':{pointsEnabled:true,rewardCodesEnabled:true,points:20,canClaim:true}});
  const {el,cleanup}=await render({session});
  expect(el.querySelectorAll('.referral-claim input')).toHaveLength(1);
  const field=el.querySelector('#movo-redeem-code');
  typeInto(field,'MOVO-ABCD2345EFGH6723');
  expect(button(el,'Add').disabled).toBe(false);
  cleanup();
});
test('cash option is visible but cannot be used without server capability',async()=>{
  serve({'/api/referrals/status':{pointsEnabled:true,points:1500},'/api/referrals/withdrawal':{requests:[]}});
  const {el,cleanup}=await render({session});
  await act(async()=>button(el,'Redeem points').click());
  await flush();
  const cash=Array.from(el.querySelectorAll('.referral-v2-option')).find(b=>b.textContent.includes('Withdraw'));
  expect(cash.disabled).toBe(true);
  expect(el.textContent).toContain('Withdrawal is not available.');
  cleanup();
});

test('used developer referral code stays hidden after reload; friend invite eligibility remains independent',async()=>{
 serve({'/api/referrals/status':{pointsEnabled:true,rewardCodesEnabled:true,referralCodeUsed:true,points:50,canClaim:false}});
 const {el,cleanup}=await render({session});
 expect(el.querySelector('.referral-claim input')).toBeNull();
 expect(el.textContent).toContain('Referral code already used.');
 expect(button(el,'Redeem points')).toBeDefined();
 cleanup();
});
test('a server-side second-code denial hides the entry and leaves the balance unchanged',async()=>{
 serve({'/api/referrals/status':{pointsEnabled:true,rewardCodesEnabled:true,points:50},'/api/referrals/reward-code':()=>reply({error:'referral_code_already_used'},false)});
 const {el,cleanup}=await render({session});
 typeInto(el.querySelector('#movo-reward-code'),'MOVO-ABCD2345EFGH6723');
 await act(async()=>button(el,'Add').click());
 expect(el.textContent).toContain('Referral code already used.');
 expect(el.querySelector('.referral-claim input')).toBeNull();
 expect(el.querySelector('.referral-stats strong').textContent).toBe('50');
 cleanup();
});

test('the sheet opens with its final layout; only the values wait for the server', async () => {
  let answer;
  serve({ '/api/referrals/status': () => new Promise(resolve => { answer = resolve; }) });
  const { el, cleanup } = await render({ session, entitlement: { referralCode: 'M47264' } });
  // Before the answer: code, buttons, stats, Redeem and the rules are all in place; the numbers are placeholders.
  expect(el.querySelector('.referral-code').textContent).toBe('M47264');
  expect(button(el, 'Copy').disabled).toBe(false);
  expect(el.querySelector('.referral-stats').getAttribute('aria-busy')).toBe('true');
  expect(el.querySelectorAll('.referral-stats .referral-value-pending')).toHaveLength(3);
  expect(button(el, 'Redeem points').disabled).toBe(true);
  expect(el.textContent).toContain('New members earn 20 points');
  expect(el.textContent).not.toContain('temporarily unavailable');
  await act(async () => answer({ ok: true, json: () => Promise.resolve({ referralCode: 'M47264', pointsEnabled: true, points: 120, referredUsers: 3, paidUpgrades: 1 }) }));
  await flush();
  expect(el.querySelector('.referral-value-pending')).toBeNull();
  expect(Array.from(el.querySelectorAll('.referral-stats strong')).map(s => s.textContent)).toEqual(['120', '3', '1']);
  expect(button(el, 'Redeem points').disabled).toBe(false);
  cleanup();
});

test('without a code yet, the code and its buttons wait in place instead of a placeholder message', async () => {
  serve({ '/api/referrals/status': () => new Promise(() => {}) });
  const { el, cleanup } = await render({ session });
  expect(el.querySelector('.referral-code .referral-value-pending')).not.toBeNull();
  expect(button(el, 'Copy').disabled).toBe(true);
  expect(button(el, 'Share').disabled).toBe(true);
  expect(el.textContent).not.toContain('Your code appears when you are online.');
  cleanup();
});

test('reopening shows the last numbers at once while they refresh, and never another account\'s', async () => {
  serve({ '/api/referrals/status': { referralCode: 'M47264', pointsEnabled: true, points: 40, referredUsers: 2, paidUpgrades: 0 } });
  (await render({ session })).cleanup();
  serve({ '/api/referrals/status': () => new Promise(() => {}) });
  const again = await render({ session });
  expect(again.el.querySelector('.referral-value-pending')).toBeNull();
  expect(Array.from(again.el.querySelectorAll('.referral-stats strong')).map(s => s.textContent)).toEqual(['40', '2', '0']);
  expect(calls.map(c => c[0])).toEqual(['/api/referrals/status']); // still refreshed
  again.cleanup();
  const other = await render({ session: { access_token: 'other', user: { id: 'u2' } } });
  expect(other.el.textContent).not.toContain('M47264');
  expect(other.el.querySelectorAll('.referral-stats .referral-value-pending')).toHaveLength(3);
  other.cleanup();
});

test('a failed load still explains it and offers Try again', async () => {
  serve({ '/api/referrals/status': () => reply({ error: 'down' }, false) });
  const { el, cleanup } = await render({ session });
  expect(el.querySelector('.referral-value-pending')).toBeNull();
  expect(el.textContent).toContain('Referral points are temporarily unavailable.');
  expect(button(el, 'Try again')).toBeDefined();
  cleanup();
});
