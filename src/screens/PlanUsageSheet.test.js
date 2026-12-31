import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { UsageSheet } from './Settings';
import { usePlanEntitlement } from '../lib/usePlanEntitlement';
import { canUseFeature } from '../lib/planAccess';
import { getStoreProducts, getStoreEntitlements, syncStorePurchases, isNativePurchasePlatform, purchaseStoreProduct, restoreStorePurchases } from '../lib/nativePurchases';

jest.mock('../lib/offlineEntitlement', () => ({
  readOfflineEntitlement: async () => null,
  saveOfflineEntitlement: async () => {},
}));
jest.mock('../lib/nativePurchases', () => ({
  isNativePurchasePlatform: jest.fn(),
  getStoreEntitlements: jest.fn(() => new Promise(() => {})), // the background re-check never finishes during the test
  syncStorePurchases: jest.fn(() => new Promise(() => {})),
  getStoreProducts: jest.fn(),
  purchaseStoreProduct: jest.fn(), restoreStorePurchases: jest.fn(), manageStoreSubscriptions: jest.fn(),
}));

global.IS_REACT_ACT_ENVIRONMENT = true;
let host, root;
beforeEach(() => {
  isNativePurchasePlatform.mockReturnValue(false);
  getStoreProducts.mockClear().mockResolvedValue([]);
  purchaseStoreProduct.mockClear();
  syncStorePurchases.mockReturnValue(new Promise(() => {}));
  getStoreEntitlements.mockReturnValue(new Promise(() => {}));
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

test('signed out: Free with View plans', () => {
  open({ session: null, entitlementReady: false, entitlement: null });
  expect(text()).toContain('Free');
  expect(text()).toContain('View plans');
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

test.each([
  ['signed out', null, null],
  ['Free', { access_token: 't', user: { id: 'owner' } }, { active: false, tier: 'free' }],
  ['Gold', { access_token: 't', user: { id: 'owner' } }, { active: true, tier: 'pro', expiresAt: '2099-01-01T00:00:00Z', source: 'store' }],
])('native %s uses one View plans action with no inline checkout or catalogue fetch', async (_, session, entitlement) => {
  isNativePurchasePlatform.mockReturnValue(true);
  const openPlans = jest.fn(), onClose = jest.fn();
  await act(async () => root.render(<UsageSheet c={{ ...base, session, entitlement, openPlans }} onClose={onClose} />));
  const sheet = document.querySelector('.plan-usage-sheet');
  expect(sheet.textContent).not.toMatch(/Available plans|Subscribe|Start my free month|Price in app|Prices may vary/);
  const actions = [...sheet.querySelectorAll('button.primary-button')];
  expect(actions.map(b => b.textContent)).toEqual(['View plans']);
  expect([...sheet.querySelectorAll('.subscription-links button')].map(b => b.textContent)).toEqual(['Restore purchases', 'Manage subscription']);
  expect(getStoreProducts).not.toHaveBeenCalled();
  expect(syncStorePurchases).not.toHaveBeenCalled();
  await act(async () => actions[0].click());
  expect(onClose).toHaveBeenCalledTimes(1);
  expect(openPlans).toHaveBeenCalledTimes(1);
  expect(purchaseStoreProduct).not.toHaveBeenCalled();
});

test('a background update from the app replaces the earlier Free plan while Usage stays open', async () => {
  isNativePurchasePlatform.mockReturnValue(true);
  const session = { access_token: 't', user: { id: 'owner' } };
  const free = { active: false, tier: 'free' };
  const refreshEntitlement = jest.fn().mockResolvedValue(free);
  getStoreEntitlements.mockResolvedValueOnce(free);
  await open({ session, entitlement: free, refreshEntitlement });
  expect(document.querySelector('.plan-usage-current strong').textContent).toBe('Free');
  await open({ session, entitlement: { active: true, tier: 'pro', expiresAt: '2099-01-01T00:00:00Z' }, refreshEntitlement });
  expect(document.querySelector('.plan-usage-current strong').textContent).toBe('Gold');
  expect(refreshEntitlement).toHaveBeenCalledTimes(1);
});

test('native Restore purchases still updates the current plan and feature access', async () => {
  isNativePurchasePlatform.mockReturnValue(true);
  const session = { access_token: 't', user: { id: 'owner' } };
  const expiresAt = '2099-01-01T00:00:00Z';
  let finishRead;
  const gold = {
    active: true, tier: 'pro', expiresAt, source: 'store', entitlements: [{ status: 'active', expiresAt }],
  };
  getStoreEntitlements.mockReturnValueOnce(new Promise(resolve => { finishRead = resolve; })).mockResolvedValue(gold);
  restoreStorePurchases.mockResolvedValueOnce({ entitlement: gold });
  function WithAccess() {
    const context = usePlanEntitlement(session);
    return <>
      <output>{canUseFeature(context.entitlement, 'cloudWrite') ? 'Sync unlocked' : 'Local'}</output>
      <UsageSheet c={{ ...base, session, ...context }} onClose={() => {}} />
    </>;
  }
  await act(async () => root.render(<WithAccess />));
  await act(async () => document.querySelector('.subscription-links button').click());
  await act(async () => finishRead({ active: false, tier: 'free' }));
  expect(document.querySelector('.plan-usage-current strong').textContent).toBe('Gold');
  expect(text()).toContain('Your purchases were restored and verified.');
  expect(document.querySelector('output').textContent).toBe('Sync unlocked');
  expect(getStoreEntitlements).toHaveBeenCalledTimes(2);
  expect(purchaseStoreProduct).not.toHaveBeenCalled();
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
});

test('native Plan & Usage retains renewal, terms, privacy and support links', async () => {
  isNativePurchasePlatform.mockReturnValue(true);
  const openLegal = jest.fn();
  await open({ session: { access_token: 't' }, openLegal });
  expect(text()).toContain('Auto-renews unless canceled.');
  expect(document.querySelector('.plan-usage-sheet a[href="mailto:support@nasrinai.com"]')).toBeTruthy();
  for (const [label, view] of [['Terms of Service','TermsOfService'], ['Privacy Policy','PrivacyPolicy']]) {
    const control = [...document.querySelectorAll('.plan-usage-sheet button')].find(b => b.textContent === label);
    await act(async () => control.click());
    expect(openLegal).toHaveBeenCalledWith(view);
  }
});
