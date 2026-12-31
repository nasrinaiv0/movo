import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import PlanOffer from './PlanOffer';
import { getStoreProducts, isNativePurchasePlatform, purchaseStoreProduct, restoreStorePurchases } from '../lib/nativePurchases';

jest.mock('../lib/nativePurchases', () => ({ getStoreProducts: jest.fn(), isNativePurchasePlatform: jest.fn(), purchaseStoreProduct: jest.fn(), restoreStorePurchases: jest.fn() }));
global.IS_REACT_ACT_ENVIRONMENT = true;
const session = { access_token: 'token', user: { id: 'u1' } };
const future = '2099-01-01T00:00:00Z';

async function render(props) {
  const el = document.createElement('div'); document.body.appendChild(el);
  const root = createRoot(el);
  const handlers = { onClose: jest.fn(), onSignIn: jest.fn(), onPlans: jest.fn(), onRefresh: jest.fn().mockResolvedValue({ tier: 'pro', active: true, expiresAt: future }), onOpenTerms: jest.fn() };
  await act(async () => root.render(<PlanOffer {...handlers} {...props} />));
  return { el, handlers, cleanup: () => { act(() => root.unmount()); el.remove(); } };
}
const artwork = node => node.querySelector('svg.movo-mark image').getAttribute('href');
const button = (el, text) => Array.from(el.querySelectorAll('button')).find(b => b.textContent.trim() === text);

beforeEach(() => { purchaseStoreProduct.mockClear(); isNativePurchasePlatform.mockReturnValue(false); getStoreProducts.mockResolvedValue([]); localStorage.removeItem('movo.store-prices.v1'); });

test('one panel: MOVO header, Monthly/Annual, and Free, Gold and Platinum tiles with their MOVO marks', async () => {
  const { el, cleanup } = await render({ session, entitlement: { tier: 'free', active: false, trialEligible: false } });
  expect(el.textContent).toContain('Upgrade MOVO');
  const scrollArea = el.querySelector('.plan-offer-scroll');
  expect(scrollArea.contains(el.querySelector('.plan-stage'))).toBe(true);
  expect(scrollArea.nextElementSibling.classList.contains('plan-panel-foot')).toBe(true);
  expect(button(el, 'Monthly').getAttribute('aria-pressed')).toBe('true');
  const tiles = Array.from(el.querySelectorAll('.plan-tile'));
  expect(tiles.map(t => t.querySelector('strong').textContent)).toEqual(['Free', 'Gold', 'Platinum']);
  expect(tiles.map(artwork)).toEqual(['/shadow/color-mark.png', '/shadow/gold-mark.png', '/shadow/platinum-mark.png']);
  // No "Gold MOVO" / "Platinum MOVO" labels on the tiles: the mark's colour says it (owner, 2026-11-09).
  expect(el.querySelector('.plan-tile-chip')).toBeNull();
  // Every tile shows its amount (owner, 2026-11-12): Free ₱0; paid plans the store price, or "Price in app" without a store.
  expect(tiles.map(t => t.textContent)).toEqual(['CurrentFree₱0.00', 'GoldPrice in app', 'PlatinumPrice in app']);
  expect(tiles[1].getAttribute('aria-checked')).toBe('true');
  // On the web no price is invented: paid tiles say "Price in app"; the only amount is Free's ₱0.
  expect(el.querySelector('.plan-view.is-active').textContent).toContain('Price in app');
  expect(el.textContent).not.toContain('₱99.00');
  expect(el.querySelector('.plan-view.is-active .plan-price')).not.toBeNull();
  // Without current quotes there is no annual discount to advertise.
  const saves = () => Array.from(el.querySelectorAll('.plan-tile')).map(t => t.querySelector('.plan-tile-badge.is-save')?.textContent || '');
  expect(saves()).toEqual(['', '', '']);
  await act(async () => button(el, 'Annual').click());
  expect(saves()).toEqual(['', '', '']);
  expect(tiles[1].textContent).toContain('Price in app');
  expect(tiles[2].textContent).toContain('Price in app');
  expect(el.querySelectorAll('.plan-tile')[0].querySelector('.plan-tile-badge').textContent).toBe('Current');
  await act(async () => button(el, 'Monthly').click());
  expect(saves()).toEqual(['', '', '']);
  // Restore purchases and Manage subscription are always there (owner, 2026-11-12), also on the website.
  const links = Array.from(el.querySelectorAll('.subscription-links button')).map(b => [b.textContent, b.disabled]);
  expect(links).toEqual([['Restore purchases', false], ['Manage subscription', false]]);
  cleanup();
});

const goldTrial = { tier: 'pro', active: true, source: 'trial', trialEligible: false, expiresAt: future };

test('Continue with Gold on the web opens the official app choices for an active trial without attempting a charge', async () => {
  purchaseStoreProduct.mockClear();
  const { el, handlers, cleanup } = await render({ session, entitlement: goldTrial, feature: 'receiptScan' });
  try {
    await act(async () => button(el, 'Annual').click());
    const cta = button(el, 'Continue with Gold');
    expect(cta.disabled).toBe(false);
    expect(cta.getAttribute('aria-expanded')).toBe('false');
    await act(async () => cta.click());
    expect(cta.getAttribute('aria-expanded')).toBe('true');
    const links = [...el.querySelectorAll('.plan-panel-foot .plan-store-options a')];
    expect(links.map(link => [link.textContent, link.pathname + link.search])).toEqual([
      ['App Store', '/api/download?platform=ios'], ['Google Play', '/api/download?platform=android'],
    ]);
    expect(links.every(link => link.rel.includes('noopener') && link.rel.includes('noreferrer'))).toBe(true);
    await act(async () => button(el, 'Monthly').click());
    expect(el.querySelector('.plan-store-options')).toBeNull();
    await act(async () => el.querySelectorAll('.plan-tile')[2].click());
    await act(async () => button(el, 'Continue with Platinum').click());
    expect(el.querySelector('.plan-store-options')).not.toBeNull();
    await act(async () => button(el, 'Continue with Platinum').click());
    expect(el.querySelector('.plan-store-options')).toBeNull();
    expect(handlers.onClose).not.toHaveBeenCalled();
    expect(purchaseStoreProduct).not.toHaveBeenCalled();
  } finally { cleanup(); }
});

test.each(['monthly', 'annual'])('Gold trial checkout waits for the live %s offer and locks the selection until verified', async period => {
  isNativePurchasePlatform.mockReturnValue(true);
  const quote = { productIdentifier: 'com.nasrinai.movo.pro.' + period, priceString: period === 'annual' ? '₱950.40' : '₱99.00' };
  let loaded, verified;
  getStoreProducts.mockReturnValueOnce(new Promise(resolve => { loaded = resolve; }));
  purchaseStoreProduct.mockClear().mockReturnValueOnce(new Promise(resolve => { verified = resolve; }));
  const { el, handlers, cleanup } = await render({ session, entitlement: goldTrial, feature: 'receiptScan' });
  try {
    if (period === 'annual') await act(async () => button(el, 'Annual').click());
    const cta = el.querySelector('.plan-cta');
    expect(cta.textContent).toBe('Checking…');
    expect(cta.disabled).toBe(true);
    await act(async () => loaded([quote]));
    expect(cta.textContent).toBe('Continue with Gold');
    expect(cta.disabled).toBe(false);
    await act(async () => cta.click());
    expect(cta.disabled).toBe(true);
    await act(async () => { cta.click(); el.querySelectorAll('.plan-tile')[2].click(); });
    expect(el.querySelector('.plan-tile.selected strong').textContent).toBe('Gold');
    expect(purchaseStoreProduct).toHaveBeenCalledTimes(1);
    expect(purchaseStoreProduct).toHaveBeenCalledWith(quote, session);
    expect(handlers.onClose).not.toHaveBeenCalled();
    await act(async () => verified({ verified: true }));
    expect(handlers.onRefresh).toHaveBeenCalledTimes(1);
    expect(handlers.onClose).toHaveBeenCalledTimes(1);
  } finally { cleanup(); }
});

test.each(['verification outage', 'stale Free plan', 'missing plan', 'failed plan refresh'])('%s directs the customer to Restore without a second checkout', async cause => {
  isNativePurchasePlatform.mockReturnValue(true);
  getStoreProducts.mockResolvedValueOnce([{ productIdentifier: 'com.nasrinai.movo.pro.monthly', priceString: '₱123' }]);
  if (cause === 'verification outage') {
    purchaseStoreProduct.mockRejectedValueOnce(Object.assign(Error('unavailable'), { code: 'verification_unavailable' }));
  } else {
    purchaseStoreProduct.mockResolvedValueOnce({ verified: true, status: 'active', tier: 'pro' });
  }
  const { el, handlers, cleanup } = await render({ session, entitlement: { tier: 'free', active: false } });
  try {
    if (cause === 'failed plan refresh') handlers.onRefresh.mockRejectedValueOnce(new Error('offline'));
    else if (cause !== 'verification outage') handlers.onRefresh.mockResolvedValueOnce(cause === 'missing plan' ? null : { active: false, tier: 'free' });
    await act(async () => button(el, 'Continue with Gold').click());
    expect(handlers.onClose).not.toHaveBeenCalled();
    expect(el.querySelector('[role="alert"]').textContent).toMatch(/restore purchases/i);
    expect(button(el, 'Continue with Gold')).toBeUndefined();
    restoreStorePurchases.mockResolvedValueOnce({ entitlement: {
      active: true, tier: 'pro', expiresAt: future, entitlements: [{ status: 'active', expiresAt: future }],
    } });
    await act(async () => button(el, 'Restore purchases').click());
    expect(handlers.onRefresh).toHaveBeenLastCalledWith({ afterPurchase: true });
    expect(handlers.onClose).toHaveBeenCalledTimes(1);
    expect(purchaseStoreProduct).toHaveBeenCalledTimes(1);
  } finally { cleanup(); }
});

test('only the visible plan accepts interaction', async () => {
  const { el, cleanup } = await render({ session });
  try {
    expect([...el.querySelectorAll('.plan-view')].map(node => node.hasAttribute('inert'))).toEqual([true, false, true]);
    await act(async () => el.querySelectorAll('.plan-tile')[2].click());
    expect([...el.querySelectorAll('.plan-view')].map(node => node.hasAttribute('inert'))).toEqual([true, true, false]);
  } finally { cleanup(); }
});

test('a missing price retries without buying, then a failed checkout keeps Gold available', async () => {
  isNativePurchasePlatform.mockReturnValue(true);
  const productIdentifier = 'com.nasrinai.movo.pro.monthly';
  getStoreProducts.mockResolvedValueOnce([{ productIdentifier }]).mockResolvedValueOnce([{ productIdentifier, priceString: '₱99.00' }]);
  purchaseStoreProduct.mockClear().mockRejectedValueOnce(new Error('Purchase could not be verified.'));
  const { el, handlers, cleanup } = await render({ session, entitlement: goldTrial });
  try {
    expect(el.querySelector('.plan-panel-foot [role="status"]').textContent).toContain('Store products are not available right now.');
    await act(async () => button(el, 'Try again').click());
    expect(purchaseStoreProduct).not.toHaveBeenCalled();
    await act(async () => button(el, 'Continue with Gold').click());
    expect(el.querySelector('.plan-panel-foot [role="alert"]').textContent).toBe('Purchase could not be verified.');
    expect(button(el, 'Continue with Gold').disabled).toBe(false);
    expect(handlers.onRefresh).not.toHaveBeenCalled();
    expect(handlers.onClose).not.toHaveBeenCalled();
    await act(async () => button(el, 'Annual').click());
    expect(el.querySelector('[role="alert"]')).toBeNull();
  } finally { cleanup(); }
});

test('a signed-out paid-plan action goes to sign in without opening store links', async () => {
  const { el, handlers, cleanup } = await render({ session: null, entitlement: { tier: 'free', trialEligible: false } });
  try {
    await act(async () => button(el, 'Sign in to continue').click());
    expect(handlers.onSignIn).toHaveBeenCalledTimes(1);
    expect(el.querySelector('.plan-store-options')).toBeNull();
  } finally { cleanup(); }
});

test('web eligibility alone never advertises or grants a free month', async () => {
  const { el, cleanup } = await render({ session, entitlement: { tier: 'free', trialEligible: true } });
  expect(el.textContent).not.toContain('1 month free');
  await act(async () => el.querySelector('.plan-cta').click());
  expect(el.querySelector('.plan-store-options').textContent).toContain('Google Play');
  expect(purchaseStoreProduct).not.toHaveBeenCalled();
  cleanup();
});

test.each(['monthly', 'annual'])('only the live %s Gold free month starts store checkout with disclosed renewal', async period => {
  isNativePurchasePlatform.mockReturnValue(true);
  const product = { productIdentifier: 'com.nasrinai.movo.pro.' + period, priceString: '₱123', freeMonth: true, offerToken: 'live' };
  getStoreProducts.mockResolvedValue([product]);
  purchaseStoreProduct.mockResolvedValue({ verified: true });
  const { el, handlers, cleanup } = await render({ session, entitlement: { tier: 'free', trialEligible: true } });
  if (period === 'annual') await act(async () => button(el, 'Annual').click());
  const shown = el.querySelector('.plan-panel-foot .plan-store-note');
  expect(shown.textContent).toContain('1 month free');
  expect(shown.textContent).toContain('₱123 / ' + (period === 'monthly' ? 'month' : 'year'));
  expect(shown.textContent).toContain('Auto-renews unless canceled.');
  expect(shown.textContent).not.toContain('no automatic charge');
  expect(el.querySelector('.plan-cta').textContent).toBe('Start my free month');
  await act(async () => el.querySelector('.plan-cta').click());
  expect(purchaseStoreProduct).toHaveBeenCalledWith(product, session);
  expect(handlers.onRefresh).toHaveBeenCalledTimes(1);
  cleanup();
});

test('the referral code field is there as soon as the panel opens, signed in or not (owner, 2026-11-12)', async () => {
  window.localStorage.removeItem('movo.pendingReferral.v1');
  // Signed in: the field shows at once, with no "Have a referral code?" step.
  let view = await render({ session, entitlement: { tier: 'free', trialEligible: true } });
  expect(view.el.querySelector('input.plan-referral-input')).not.toBeNull();
  expect(button(view.el, 'Have a referral code?')).toBeUndefined();
  view.cleanup();
  // Still loading the plan check (no entitlement yet) and signed out: the field is there too, and a code typed now
  // is kept for after sign-in.
  view = await render({ session: null, entitlement: null });
  const input = view.el.querySelector('input.plan-referral-input');
  expect(input).not.toBeNull();
  await act(async () => {
    Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(input, 'm78038');
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await act(async () => view.el.querySelector('.plan-cta').click());
  expect(view.handlers.onSignIn).toHaveBeenCalled();
  view.cleanup();
  view = await render({ session, entitlement: { tier: 'free', trialEligible: true } });
  expect(view.el.querySelector('input.plan-referral-input').value).toBe('M78038');
  view.cleanup();
});

test('in the app, the store price drives the panel and Continue buys the selected plan and period', async () => {
  isNativePurchasePlatform.mockReturnValue(true);
  getStoreProducts.mockResolvedValue([
    { productIdentifier: 'com.nasrinai.movo.proplus.monthly', priceString: '₱349.00', price: 349, currencyCode: 'PHP' },
    { productIdentifier: 'com.nasrinai.movo.proplus.annual', priceString: '₱3,490.00', price: 3490, currencyCode: 'PHP' },
  ]);
  purchaseStoreProduct.mockResolvedValue({});
  const { el, handlers, cleanup } = await render({ session, entitlement: { tier: 'pro', active: true, expiresAt: future, trialEligible: false } });
  await act(async () => el.querySelectorAll('.plan-tile')[2].click());
  expect(el.querySelector('.plan-tile.selected strong').textContent).toBe('Platinum');
  expect(el.querySelector('.plan-view.is-active .plan-price').textContent).toContain('₱349.00');
  expect(el.querySelector('.plan-view.is-active .plan-price').textContent).toContain('or ₱3,490.00 / year');
  expect(el.querySelector('.plan-view.is-active .plan-price').textContent).toContain('(save 17%)');
  // The tiles carry the store amount for the chosen period, and Annual shows the saving.
  expect(el.querySelectorAll('.plan-tile-price')[2].textContent).toBe('₱349.00/mo');
  const annualButton = Array.from(el.querySelectorAll('.plan-period button')).find(b => b.textContent.startsWith('Annual'));
  await act(async () => annualButton.click());
  // With store prices the plan's own saving shows (17% here); the current plan (Pro) keeps "Current" instead.
  expect(el.querySelectorAll('.plan-tile')[2].querySelector('.plan-tile-badge.is-save').textContent).toBe('Save 17%');
  expect(el.querySelectorAll('.plan-tile')[1].querySelector('.plan-tile-badge').textContent).toBe('Current');
  expect(el.querySelector('.plan-view.is-active .plan-price strong').textContent).toBe('₱3,490.00');
  expect(el.querySelectorAll('.plan-tile-price')[2].textContent).toBe('₱3,490.00/yr');
  handlers.onRefresh.mockResolvedValueOnce({ tier: 'pro_plus', active: true, expiresAt: future });
  await act(async () => el.querySelector('.plan-cta').click());
  expect(purchaseStoreProduct).toHaveBeenCalledWith(expect.objectContaining({ productIdentifier: 'com.nasrinai.movo.proplus.annual', priceString: '₱3,490.00' }), session);
  expect(handlers.onRefresh).toHaveBeenCalled();
  expect(handlers.onClose).toHaveBeenCalledTimes(1);
  cleanup();
});

test('the current plan cannot be bought again and Terms open from the fine print', async () => {
  const { el, handlers, cleanup } = await render({ session, entitlement: { tier: 'pro', active: true, expiresAt: future } });
  expect(el.querySelector('.plan-tile.selected').textContent).toContain('Current');
  expect(el.querySelector('.plan-cta').disabled).toBe(true);
  await act(async () => button(el, 'Terms apply.').click());
  expect(handlers.onOpenTerms).toHaveBeenCalled();
  cleanup();
});

test('a phone whose store returns no subscriptions explains why and can ask again, instead of a grey button', async () => {
  isNativePurchasePlatform.mockReturnValue(true);
  getStoreProducts.mockResolvedValueOnce([]).mockResolvedValueOnce([]);
  const entitlement = { plan: 'pro', source: 'trial', trialEligible: false, expiresAt: future };
  const { el, cleanup } = await render({ session, entitlement, feature: 'automation' });
  const cta = el.querySelector('.plan-cta');
  expect(cta.disabled).toBe(false);
  expect(cta.textContent).toBe('Try again');
  expect(el.textContent).toContain('The store has no MOVO subscriptions for this account yet.');
  await act(async () => { cta.click(); await Promise.resolve(); });
  expect(getStoreProducts).toHaveBeenCalledTimes(2);
  cleanup();
});

test('a store that fails to load says so and offers a retry', async () => {
  isNativePurchasePlatform.mockReturnValue(true);
  getStoreProducts.mockRejectedValueOnce(new Error('BillingUnavailable'));
  const entitlement = { plan: 'free', source: 'none', trialEligible: false };
  const { el, cleanup } = await render({ session, entitlement, feature: 'automation' });
  expect(el.querySelector('.plan-cta').textContent).toBe('Try again');
  expect(el.textContent).toContain('The store could not load MOVO subscriptions.');
  cleanup();
});

test('a partially loaded catalog retries the missing period and buys only its returned live quote', async () => {
  isNativePurchasePlatform.mockReturnValue(true);
  purchaseStoreProduct.mockClear();
  purchaseStoreProduct.mockResolvedValue({});
  const monthly = { productIdentifier: 'com.nasrinai.movo.proplus.monthly', basePlanId: 'platinum-monthly', offerToken: 'monthly-test-offer', priceString: '₱149.00', price: 149, currencyCode: 'PHP' };
  const annual = { productIdentifier: 'com.nasrinai.movo.proplus.annual', basePlanId: 'platinum-annual', offerToken: 'annual-test-offer', priceString: '₱1,430.40', price: 1430.4, currencyCode: 'PHP' };
  getStoreProducts.mockResolvedValueOnce([monthly]).mockResolvedValueOnce([monthly, annual]);
  const { el, handlers, cleanup } = await render({ session, entitlement: { tier: 'free', active: false, trialEligible: false }, feature: 'automation' });
  expect(el.querySelector('.plan-cta').textContent).toBe('Continue with Platinum');
  await act(async () => button(el, 'Annual').click());
  expect(el.querySelector('.plan-cta').disabled).toBe(false);
  expect(el.querySelector('.plan-cta').textContent).toBe('Try again');
  expect(el.textContent).toContain('Store products are not available right now.');
  expect(el.textContent).not.toContain('The store has no MOVO subscriptions for this account yet.');
  await act(async () => el.querySelector('.plan-cta').click());
  expect(purchaseStoreProduct).not.toHaveBeenCalled();
  expect(el.querySelector('.plan-cta').textContent).toBe('Continue with Platinum');
  handlers.onRefresh.mockResolvedValueOnce({ tier: 'pro_plus', active: true, expiresAt: future });
  await act(async () => el.querySelector('.plan-cta').click());
  expect(purchaseStoreProduct).toHaveBeenCalledTimes(1);
  expect(purchaseStoreProduct).toHaveBeenCalledWith(annual, session);
  expect(handlers.onRefresh).toHaveBeenCalledTimes(1);
  expect(handlers.onClose).toHaveBeenCalledTimes(1);
  cleanup();
});

test('an expired Play offer requires refresh before a new confirmation', async () => {
  isNativePurchasePlatform.mockReturnValue(true);
  const quote = { productIdentifier: 'com.nasrinai.movo.pro.monthly', basePlanId: 'monthly', offerToken: 'expired', priceString: '₱99.00' };
  const refreshed = { ...quote, offerToken: 'new', priceString: '₱109.00' };
  getStoreProducts.mockResolvedValueOnce([quote]).mockResolvedValueOnce([refreshed]);
  purchaseStoreProduct.mockClear().mockRejectedValueOnce(Object.assign(new Error('Refresh prices'), { code: 'store_offer_changed' }));
  const { el, cleanup } = await render({ session, entitlement: { tier: 'free', trialEligible: false } });
  try {
    await act(async () => el.querySelector('.plan-cta').click());
    expect(el.querySelector('.plan-cta').textContent).toBe('Try again');
    await act(async () => el.querySelector('.plan-cta').click());
    expect(purchaseStoreProduct).toHaveBeenCalledTimes(1);
    expect(el.textContent).toContain('₱109.00');
    expect(el.querySelector('.plan-cta').textContent).toBe('Continue with Gold');
  } finally { cleanup(); }
});

test.each([['receiptScan', 'Gold'], ['automation', 'Platinum']])(
  '%s names its required plan in the upgrade heading and selects it by default',
  async (feature, plan) => {
    const { el, cleanup } = await render({ session, entitlement: { tier: 'free', trialEligible: false }, feature });
    expect(el.querySelector('h2').textContent).toBe(`Unlock with ${plan}`);
    expect(el.querySelector('.plan-tile.selected strong').textContent).toBe(plan);
    cleanup();
  },
);

test('every plan view shares one stage, so choosing another plan cannot change the panel size', async () => {
  const { el, cleanup } = await render({ session, entitlement: { tier: 'free', trialEligible: false } });
  const views = Array.from(el.querySelectorAll('.plan-stage > .plan-view'));
  expect(views.map(v => v.className)).toEqual(['plan-view tier-free', 'plan-view tier-pro is-active', 'plan-view tier-pro_plus']);
  expect(views.filter(v => v.getAttribute('aria-hidden') === 'true')).toHaveLength(2);
  await act(async () => el.querySelectorAll('.plan-tile')[2].click());
  const after = Array.from(el.querySelectorAll('.plan-stage > .plan-view'));
  expect(after).toHaveLength(3);
  expect(after[2].classList.contains('is-active')).toBe(true);
  expect(after[1].getAttribute('aria-hidden')).toBe('true');
  cleanup();
});

test('one table compares Free, Gold and Platinum, and the chosen plan\'s column is highlighted (owner, 2026-12-14)', async () => {
  const { el, cleanup } = await render({ session, entitlement: { tier: 'free', active: false, trialEligible: false } });
  const table = el.querySelector('table.plan-table');
  expect(Array.from(table.querySelectorAll('thead th')).map(th => th.textContent)).toEqual(['Free', 'Gold', 'Platinum']);
  const row = name => Array.from(table.querySelectorAll('tbody tr')).find(tr => tr.querySelector('th').textContent === name);
  const marks = name => Array.from(row(name).querySelectorAll('td .sr-only')).map(cell => cell.textContent);
  expect(marks('Export & import')).toEqual(['Included', 'Included', 'Included']);
  expect(marks('Cloud Sync')).toEqual(['Not included', 'Included', 'Included']);
  expect(marks('Automatic logging')).toEqual(['Not included', 'Not included', 'Included']);
  // Gold is selected first; choosing Platinum moves the highlight to its column.
  expect(table.querySelector('thead th.is-selected').textContent).toBe('Gold');
  await act(async () => { el.querySelectorAll('.plan-tile')[2].click(); });
  expect(table.querySelector('thead th.is-selected').textContent).toBe('Platinum');
  expect(row('Cloud Sync').querySelectorAll('td')[2].classList.contains('is-selected')).toBe(true);
  // The per-plan feature lists are gone: the table is the one comparison.
  expect(el.querySelector('.plan-features')).toBeNull();
  expect(el.querySelector('.plan-sky')).not.toBeNull();
  expect(el.querySelectorAll('.plan-sky i')).toHaveLength(4);
  expect(el.querySelector('.plan-sky').classList.contains('is-paused')).toBe(false);
  cleanup();
});

test('the plan glow pauses when hidden and resumes on return', async () => {
  const visibility = jest.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
  const { el, cleanup } = await render({ session, entitlement: { tier: 'free', active: false } });
  try {
    const sky = el.querySelector('.plan-sky');
    expect(sky.classList.contains('is-paused')).toBe(true);
    for (const state of ['visible', 'hidden', 'visible']) {
      visibility.mockReturnValue(state);
      act(() => document.dispatchEvent(new Event('visibilitychange')));
      expect(sky.classList.contains('is-paused')).toBe(state === 'hidden');
    }
  } finally {
    cleanup();
    visibility.mockRestore();
  }
});

test('paid plans expose privacy, terms and support before checkout without starting a purchase', async () => {
  const onOpenPrivacy = jest.fn();
  const { el, handlers, cleanup } = await render({ session, onOpenPrivacy });
  try {
    for (const tier of [1, 2]) {
      await act(async () => el.querySelectorAll('.plan-tile')[tier].click());
      const active = el.querySelector('.plan-view.is-active');
      expect(active.querySelector('a[href="mailto:support@nasrinai.com"]')).toBeTruthy();
      await act(async () => button(active, 'Privacy Policy').click());
      await act(async () => button(active, 'Terms apply.').click());
      expect(onOpenPrivacy).toHaveBeenCalledTimes(tier);
      expect(handlers.onOpenTerms).toHaveBeenCalledTimes(tier);
      for (const link of el.querySelectorAll('.plan-view:not(.is-active) .plan-fine a, .plan-view:not(.is-active) .plan-fine button')) {
        expect(link.tabIndex).toBe(-1);
      }
    }
    expect(purchaseStoreProduct).not.toHaveBeenCalled();
  } finally { cleanup(); }
});
