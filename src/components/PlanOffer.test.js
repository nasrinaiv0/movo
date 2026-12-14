import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import PlanOffer from './PlanOffer';
import { getStoreProducts, isNativePurchasePlatform, purchaseStoreProduct } from '../lib/nativePurchases';

jest.mock('../lib/nativePurchases', () => ({ getStoreProducts: jest.fn(), isNativePurchasePlatform: jest.fn(), purchaseStoreProduct: jest.fn() }));
global.IS_REACT_ACT_ENVIRONMENT = true;
const session = { access_token: 'token', user: { id: 'u1' } };
const future = '2099-01-01T00:00:00Z';

async function render(props) {
  const el = document.createElement('div'); document.body.appendChild(el);
  const root = createRoot(el);
  const handlers = { onClose: jest.fn(), onSignIn: jest.fn(), onPlans: jest.fn(), onRefresh: jest.fn().mockResolvedValue(undefined), onOpenTerms: jest.fn() };
  await act(async () => root.render(<PlanOffer {...handlers} {...props} />));
  return { el, handlers, cleanup: () => { act(() => root.unmount()); el.remove(); } };
}
const artwork = node => node.querySelector('svg.movo-mark image').getAttribute('href');
const button = (el, text) => Array.from(el.querySelectorAll('button')).find(b => b.textContent.trim() === text);

beforeEach(() => { isNativePurchasePlatform.mockReturnValue(false); getStoreProducts.mockResolvedValue([]); localStorage.removeItem('movo.store-prices.v1'); });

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
  expect(tiles.map(t => t.textContent)).toEqual(['CurrentFree₱0.00', 'Gold₱99.00/mo', 'Platinum₱149.00/mo']);
  expect(tiles[1].getAttribute('aria-checked')).toBe('true');
  // On the web no price is invented: paid tiles say "Price in app"; the only amount is Free's ₱0.
  expect(el.querySelector('.plan-view.is-active').textContent).toContain('Prices may vary by store and region.');
  expect(el.textContent).toContain('₱99.00');
  expect(el.querySelector('.plan-view.is-active .plan-price')).not.toBeNull();
  // "Save 20%" sits on the Pro and Pro+ plans once Annual is chosen (owner, 2026-11-12): the owner's annual pricing,
  // since the website has no store prices. Free keeps its "Current" badge; Monthly shows no saving.
  const saves = () => Array.from(el.querySelectorAll('.plan-tile')).map(t => t.querySelector('.plan-tile-badge.is-save')?.textContent || '');
  expect(saves()).toEqual(['', '', '']);
  await act(async () => button(el, 'Annual').click());
  expect(saves()).toEqual(['', 'Save 20%', 'Save 20%']);
  expect(el.querySelectorAll('.plan-tile')[0].querySelector('.plan-tile-badge').textContent).toBe('Current');
  await act(async () => button(el, 'Monthly').click());
  expect(saves()).toEqual(['', '', '']);
  // Restore purchases and Manage subscription are always there (owner, 2026-11-12), also on the website.
  const links = Array.from(el.querySelectorAll('.subscription-links button')).map(b => [b.textContent, b.disabled]);
  expect(links).toEqual([['Restore purchases', false], ['Manage subscription', false]]);
  cleanup();
});

test('a first-time person gets the free month with the white MOVO mark and no automatic charge', async () => {
  const { el, cleanup } = await render({ session, entitlement: { tier: 'free', trialEligible: true } });
  expect(el.textContent).toContain('1 month free');
  expect(el.textContent).toContain('no automatic charge');
  expect(artwork(el.querySelector('.plan-view.is-active .plan-price'))).toBe('/shadow/white-mark.png'); // white mark
  expect(el.querySelector('.plan-cta').textContent).toBe('Start my free month');
  // The free month never renews, so the fine print must not say it does.
  const shown = el.querySelector('.plan-view.is-active');
  expect(shown.textContent).toContain('The free month ends on its own; nothing renews.');
  expect(shown.textContent).not.toContain('Auto-renews');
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
  await act(async () => el.querySelector('.plan-cta').click());
  expect(purchaseStoreProduct).toHaveBeenCalledWith(expect.objectContaining({ productIdentifier: 'com.nasrinai.movo.proplus.annual', priceString: '₱3,490.00' }), session);
  expect(handlers.onRefresh).toHaveBeenCalled();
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
  await act(async () => el.querySelector('.plan-cta').click());
  expect(purchaseStoreProduct).toHaveBeenCalledTimes(1);
  expect(purchaseStoreProduct).toHaveBeenCalledWith(annual, session);
  expect(handlers.onRefresh).toHaveBeenCalledTimes(1);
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
