import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { UsageSheet } from './Settings';
import { getStoreProducts, isNativePurchasePlatform, purchaseStoreProduct } from '../lib/nativePurchases';

jest.mock('../lib/nativePurchases', () => ({
  isNativePurchasePlatform: jest.fn(),
  getStoreEntitlements: () => new Promise(() => {}), // the background re-check never finishes during the test
  syncStorePurchases: () => new Promise(() => {}),
  getStoreProducts: jest.fn(),
  purchaseStoreProduct: jest.fn(), restoreStorePurchases: jest.fn(), manageStoreSubscriptions: jest.fn(),
}));

global.IS_REACT_ACT_ENVIRONMENT = true;
let host, root;
beforeEach(() => {
  isNativePurchasePlatform.mockReturnValue(false);
  getStoreProducts.mockResolvedValue([]);
  host = document.createElement('div'); document.body.append(host); root = createRoot(host);
});
afterEach(() => { act(() => root.unmount()); host.remove(); });

const base = { cloudMode: true, txs: new Array(76).fill({}), accountsView: new Array(10).fill({}), subscriptions: new Array(5).fill({}), openPlans: jest.fn() };
const open = (c) => act(() => root.render(<UsageSheet c={{ ...base, ...c }} onClose={() => {}} />));
const text = () => document.body.textContent;

test('a Platinum customer sees Platinum at once, while the background re-check is still running', () => {
  open({ session: { access_token: 't' }, entitlementReady: true, entitlement: { active: true, tier: 'pro_plus', expiresAt: '2027-11-09T00:00:00Z', source: 'store' } });
  expect(document.querySelector('.plan-usage-current').className).toContain('tier-pro_plus');
  expect(text()).toContain('Platinum');
  expect(text()).not.toMatch(/\bFree\b/);
  expect(text()).toContain('View plans');
  expect(text()).not.toContain('Upgrade MOVO');
  expect([...document.querySelectorAll('.plan-usage-stats strong')].map(n => n.textContent).slice(0, 3)).toEqual(['76', '10', '5']);
});

test('a plan not yet checked is never shown as Free', () => {
  open({ session: { access_token: 't' }, entitlementReady: false, entitlement: null });
  expect(document.querySelector('.plan-usage-current').className).toContain('tier-checking');
  expect(text()).toContain('Checking…');
  expect(text()).not.toMatch(/\bFree\b/);
  expect(text()).not.toContain('Upgrade MOVO');
});

test('signed out: Free with Upgrade', () => {
  open({ session: null, entitlementReady: false, entitlement: null });
  expect(text()).toContain('Free');
  expect(text()).toContain('Upgrade MOVO');
});

test('Restore purchases and Manage subscription are always there, on the website and signed out (owner, 2026-11-12)', () => {
  const startAccount = jest.fn();
  open({ session: null, entitlementReady: false, entitlement: null, startAccount });
  const buttons = [...document.querySelectorAll('.subscription-links button')];
  expect(buttons.map(b => [b.textContent, b.disabled])).toEqual([['Restore purchases', false], ['Manage subscription', false]]);
  act(() => buttons[0].click());
  expect(startAccount).toHaveBeenCalledWith('signin');
});

test('a Platinum customer from the store also has both buttons', () => {
  open({ session: { access_token: 't' }, entitlementReady: true, entitlement: { active: true, tier: 'pro_plus', expiresAt: '2027-11-09T00:00:00Z', source: 'store' } });
  expect([...document.querySelectorAll('.subscription-links button')].map(b => b.textContent)).toEqual(['Restore purchases', 'Manage subscription']);
});

test('Play price failure offers retry, then enables Subscribe only on the plan with a live quote', async () => {
  isNativePurchasePlatform.mockReturnValue(true);
  getStoreProducts.mockRejectedValueOnce(new Error('Billing unavailable')).mockResolvedValueOnce([
    { productIdentifier: 'com.nasrinai.movo.pro.monthly', priceString: '₱99.00', offerToken: 'quote' },
  ]);
  await act(async () => root.render(<UsageSheet c={{ ...base, session: { access_token: 't' } }} onClose={() => {}} />));
  const planButtons = () => [...document.querySelectorAll('.plan-store-prices button')];
  expect(planButtons()[0].textContent).toBe('Try again');
  expect(planButtons()[0].disabled).toBe(false);
  await act(async () => planButtons()[0].click());
  expect(planButtons().map(button => button.textContent)).toEqual(['Subscribe', 'Try again', 'Try again', 'Try again']);
  expect(purchaseStoreProduct).not.toHaveBeenCalled();
});

test('an expired Play offer on Plan & Usage can refresh without restarting checkout', async () => {
  isNativePurchasePlatform.mockReturnValue(true);
  const quote = { productIdentifier: 'com.nasrinai.movo.pro.monthly', basePlanId: 'monthly', offerToken: 'expired', priceString: '₱99.00' };
  getStoreProducts.mockResolvedValueOnce([quote]).mockResolvedValueOnce([{ ...quote, offerToken: 'new', priceString: '₱109.00' }]);
  purchaseStoreProduct.mockClear().mockRejectedValueOnce(Object.assign(new Error('Refresh prices'), { code: 'store_offer_changed' }));
  await act(async () => root.render(<UsageSheet c={{ ...base, session: { access_token: 't' } }} onClose={() => {}} />));
  const action = () => document.querySelector('.plan-store-prices button');
  await act(async () => action().click());
  expect(action().textContent).toBe('Try again');
  await act(async () => action().click());
  expect(purchaseStoreProduct).toHaveBeenCalledTimes(1);
  expect(action().textContent).toBe('Subscribe');
  expect(text()).toContain('₱109.00');
});

test('on the website each plan is one row with both billing periods, the current plan is marked, and notes stay short', () => {
  open({ session: { access_token: 't' }, entitlementReady: true, entitlement: { active: true, tier: 'pro_plus', expiresAt: '2027-11-09T00:00:00Z', source: 'store' } });
  const rows = [...document.querySelectorAll('.plan-tier-prices li')];
  expect(rows.map(row => row.querySelector('strong').textContent)).toEqual(['Gold', 'Platinum']);
  expect(rows.map(row => row.querySelectorAll('.plan-tier-amounts > span').length)).toEqual([2, 2]);
  expect([...document.querySelectorAll('.plan-tier-amounts b')].map(el => el.textContent)).toEqual(Array(4).fill('Price in app'));
  // Each plan carries its metallic badge (Gold, Platinum), decorative beside the visible name.
  expect(rows.map(row => row.querySelector('.plan-tier-logo .plan-badge-mark').className)).toEqual([expect.stringContaining('tone-gold'), expect.stringContaining('tone-platinum')]);
  expect(rows.every(row => row.querySelector('.plan-tier-logo').getAttribute('aria-hidden') === 'true')).toBe(true);
  expect(rows[1].className).toBe('is-current');
  expect(rows[1].textContent).toContain('Current plan');
  expect(rows[0].textContent).not.toContain('Current plan');
  expect(document.querySelector('.plan-store-prices')).toBeNull();
  expect(text()).toContain('Prices may vary by store and region.');
  expect(text()).toContain('Subscribe in the MOVO iOS or Android app.');
  expect(text()).not.toContain('Reference or last store prices');
  expect(text()).not.toContain('Subscriptions are billed and managed by Apple or Google');
});

test('in the apps the short billing note replaces the long one', async () => {
  isNativePurchasePlatform.mockReturnValue(true);
  await act(async () => root.render(<UsageSheet c={{ ...base, session: { access_token: 't' } }} onClose={() => {}} />));
  expect(text()).toContain('Billed by Apple or Google. Cancel anytime in your store account.');
  expect(text()).not.toContain('Subscribe in the MOVO iOS or Android app.');
  expect(document.querySelectorAll('.plan-store-prices button')).toHaveLength(4);
});

test('the store trial in Settings discloses renewal and sends the selected live offer', async () => {
  isNativePurchasePlatform.mockReturnValue(true);
  const quote = { productIdentifier: 'com.nasrinai.movo.pro.monthly', priceString: '₱99.00', freeMonth: true, offerToken: 'trial' };
  const session = { access_token: 't', user: { id: 'fictional' } };
  getStoreProducts.mockResolvedValueOnce([quote]);
  purchaseStoreProduct.mockRejectedValueOnce(new Error('Canceled'));
  await act(async () => root.render(<UsageSheet c={{ ...base, session }} onClose={() => {}} />));
  const row = document.querySelector('.plan-store-prices .settings-row');
  expect(row.textContent).toContain('1 month free');
  expect(row.textContent).toContain('₱99.00 · Monthly');
  expect(row.textContent).toContain('Auto-renews unless canceled.');
  expect(row.querySelector('button').textContent).toBe('Start my free month');
  await act(async () => row.querySelector('button').click());
  expect(purchaseStoreProduct).toHaveBeenCalledWith(quote, session);
  expect(text()).toContain('Canceled');
});

test('the native purchase list discloses renewal, terms, privacy and support for regular prices', async () => {
  isNativePurchasePlatform.mockReturnValue(true);
  const openLegal = jest.fn();
  getStoreProducts.mockResolvedValue([{ productIdentifier: 'com.nasrinai.movo.pro.monthly', priceString: '₱99.00' }]);
  await open({ session: { access_token: 't' }, openLegal });
  expect(text()).toContain('Auto-renews unless canceled.');
  expect(document.querySelector('.plan-usage-sheet a[href="mailto:support@nasrinai.com"]')).toBeTruthy();
  for (const [label, view] of [['Terms of Service','TermsOfService'], ['Privacy Policy','PrivacyPolicy']]) {
    const control = [...document.querySelectorAll('.plan-usage-sheet button')].find(b => b.textContent === label);
    await act(async () => control.click());
    expect(openLegal).toHaveBeenCalledWith(view);
  }
});

test('Plan & Usage exposes the legal documents even when the native billing bridge is unavailable', () => {
  open({ session: null, openLegal: jest.fn() });
  expect(document.querySelector('.plan-usage-fineprint').textContent).toContain('Terms of Service');
  expect(document.querySelector('.plan-usage-fineprint').textContent).toContain('Privacy Policy');
});

test('native Plan & Usage shows subscription benefits beside price before checkout', async () => {
  isNativePurchasePlatform.mockReturnValue(true);
  await open({ session: { access_token: 't' }, openLegal: jest.fn() });
  const rows = [...document.querySelectorAll('.plan-store-prices .settings-row')];
  expect(rows[0].textContent).toContain('Cloud Sync');
  expect(rows[0].textContent).toContain('Insights & briefings');
  expect(rows[2].textContent).toContain('Everything in Gold');
  expect(rows[2].textContent).toContain('Automatic logging');
});
