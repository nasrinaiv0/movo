import { seedPreferenceFixture } from './testPreferenceFixtures';
import 'fake-indexeddb/auto';
import { webcrypto } from 'crypto';
import { clearHybridOwner } from './lib/hybridLocalStore';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';

if(typeof global.structuredClone!=='function')global.structuredClone=value=>JSON.parse(JSON.stringify(value));
Object.defineProperty(globalThis,'crypto',{value:webcrypto,configurable:true});

const OWNER = '123e4567-e89b-42d3-a456-426614174000';
const ACCOUNT = '123e4567-e89b-42d3-a456-426614174001';
let mockAuthCallback;
let mockReleaseRecovery;
const mockGetEntitlements = jest.fn();
jest.mock('./lib/nativePurchases', () => ({
  ...jest.requireActual('./lib/nativePurchases'),
  getStoreEntitlements: (...args) => mockGetEntitlements(...args),
  isNativePurchasePlatform: () => false,
}));
jest.mock('./lib/hybridWorkspaceRecovery', () => ({
  recoverHybridWorkspace: jest.fn(() => new Promise(resolve => { mockReleaseRecovery = resolve; })),
}));
jest.mock('./lib/liveSessions',()=>({
  ...jest.requireActual('./lib/liveSessions'),
  readPulse:async owner=>({owner,session:'e'.repeat(64),version:null}),
}));
jest.mock('./lib/supabaseClient', () => ({
  supabaseConfigured: true,
  supabase: {
    auth: { onAuthStateChange: callback => { mockAuthCallback = callback; return { data: { subscription: { unsubscribe() {} } } }; } },
    storage: { from: () => ({ remove: async () => ({}), upload: async () => ({ error: null }) }) },
  },
}));
jest.mock('./lib/financeRepository', () => ({
  getCurrentSession: jest.fn(), deleteMyAccount: jest.fn(), signOut: jest.fn(),
  sendEmailCode: jest.fn(async () => ({})), verifyEmailCode: jest.fn(),
  listAccounts: jest.fn(async () => []), listTransactions: jest.fn(async () => []),
  listBudgets: async () => [], listAutomationInbox: async () => [],
  loadPreferences: jest.fn(async () => null), savePreferences: async () => null, savePreferencesIfUnchanged: jest.fn(async () => ({ updated_at: 'saved' })),
  purgeArchivedAutomations: async () => null, listArchivedAutomations: async () => [],
}));
jest.mock('./lib/localAttachments', () => ({
  ...jest.requireActual('./lib/localAttachments'), removeLocalAttachments: jest.fn(),
}));
jest.mock('./lib/obligationsRepository', () => ({
  listAccountingPostings: async () => [],
  listAccountingActivities: async () => [],
  listLoans: async () => [],
  listReceivables: async () => [],
}));
jest.mock('./lib/billsRepository', () => ({ listBills: async () => [], listOccurrences: async () => [] }));
// eslint-disable-next-line import/first
import App from './App';
// eslint-disable-next-line import/first
import { saveOfflineWorkspace, loadOfflineWorkspace } from './lib/offlineWorkspaceStore';
// eslint-disable-next-line import/first
import { recoverHybridWorkspace } from './lib/hybridWorkspaceRecovery';
// eslint-disable-next-line import/first
import { deleteMyAccount, getCurrentSession, signOut, verifyEmailCode, listAccounts, listTransactions, loadPreferences, savePreferencesIfUnchanged } from './lib/financeRepository';
// eslint-disable-next-line import/first
import { removeLocalAttachments } from './lib/localAttachments';

global.IS_REACT_ACT_ENVIRONMENT = true;
window.scrollTo = jest.fn();

const click = async (container, name) => {
  const button = Array.from(container.querySelectorAll('button')).find(item => item.getAttribute('aria-label') === name || item.textContent.trim() === name || item.querySelector('strong')?.textContent === name);
  if (!button) throw new Error('Button not found: ' + name);
  await act(async () => { button.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
};
const nav = (container, name) => click(container, name);

describe('sign-in session handoff', () => {
  jest.setTimeout(15000);
  let container; let root;
  async function finishRecovery(selector) {
    await act(async()=>{mockReleaseRecovery();});
    // The journal uses IndexedDB and finishes on a later task. Wait for the
    // actual recovery outcome before testing controls or fallback actions.
    for(let i=0;i<100&&!container.querySelector(selector);i+=1){
      await act(async()=>{await new Promise(resolve=>setTimeout(resolve,10));});
    }
    expect(container.querySelector(selector)).not.toBeNull();
  }
  const token = signature => 'eyJhbGciOiJub25lIn0.' + btoa(JSON.stringify({session_id:'123e4567-e89b-42d3-a456-426614174080'})).replace(/=+$/,'') + '.' + signature;
  const session = { expires_at: Math.floor(Date.now()/1000)+3600, user: { id: OWNER, email: 'owner@example.test' }, access_token: token('initial') };
  beforeEach(async () => {
    await clearHybridOwner(OWNER);
    localStorage.clear();
    seedPreferenceFixture(OWNER, JSON.stringify({ planWelcomeSeen: true, onboarded: true, tutorialSeen: true }));
    mockGetEntitlements.mockReset();
    mockGetEntitlements.mockImplementation(() => new Promise(() => {}));
    getCurrentSession.mockResolvedValue(null);
    recoverHybridWorkspace.mockReset();
    recoverHybridWorkspace.mockImplementation(() => new Promise(resolve => { mockReleaseRecovery = resolve; }));
    container = document.createElement('div'); document.body.appendChild(container);
    root = createRoot(container);
    await act(async () => { root.render(<App />); });
  });
  afterEach(() => { act(() => root.unmount()); container.remove(); localStorage.clear(); });

  test('auth events recover the owner cache; the first screen waits briefly for the cloud, then shows the saved copy', async () => {
    const working = { financial_accounts: [{ id: ACCOUNT, user_id: OWNER, name: 'Saved bank', account_type: 'bank', currency: 'PHP', opening_balance: 5000 }], transactions: [] };
    saveOfflineWorkspace(OWNER, { version: 2, owner: OWNER, baseline: working, working, dirty: false, lastConfirmedAt: '2026-11-10T00:00:00Z' });
    await act(async () => { mockAuthCallback('SIGNED_IN', session); await new Promise(resolve => setTimeout(resolve, 10)); });
    expect(container.textContent).toContain('Preparing your secure MOVO space');
    const splash = container.querySelector('.movo-session-splash[role="status"]');
    expect(splash).not.toBeNull();
    expect(splash.querySelector('svg.movo-mark')).not.toBeNull();
    expect(splash.querySelector('.w').textContent).toBe('MOVO');
    expect(splash.querySelector('.s').textContent).toBe('Money Organizer & Visual Outflow');
    expect(splash.querySelector('.brand-mark')).toBeNull();
    expect(container.querySelector('.bottom-nav')).toBeNull();
    // The real entitlement hook has now rerendered with a complete session.
    // Previously its changing callback tore down the auth effect mid-recovery.
    await act(async () => { mockReleaseRecovery(); await new Promise(resolve => setTimeout(resolve, 50)); });
    // Opening MOVO syncs first (owner, 2026-11-11): the cloud has not answered, so the launch screen stays…
    expect(container.querySelector('.bottom-nav')).toBeNull();
    expect(container.querySelector('.movo-session-splash')).not.toBeNull();
    // …for at most four seconds, then the saved copy shows while the check continues.
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 4100)); });
    expect(container.querySelector('.bottom-nav')).not.toBeNull();
    expect(container.textContent).not.toContain('Preparing your secure MOVO space');
    expect(container.querySelector('.movo-session-splash')).toBeNull();
    expect(mockGetEntitlements).toHaveBeenCalledTimes(1);
    expect(mockGetEntitlements).toHaveBeenCalledWith(session);
    await nav(container, 'Wallet');
    expect(container.textContent).toContain('₱5,000.00');
    await act(async () => { mockAuthCallback('TOKEN_REFRESHED', { ...session, access_token: token('renewed') }); await new Promise(resolve => setTimeout(resolve, 10)); });
    expect(container.querySelector('.bottom-nav')).not.toBeNull();
    expect(mockGetEntitlements).toHaveBeenLastCalledWith({ ...session, access_token: token('renewed') });
  });

  test('an accepted email code shows its success moment over the opening screen without holding the account back', async () => {
    const answer = {};
    verifyEmailCode.mockImplementationOnce(() => new Promise(resolve => { answer.resolve = resolve; }));
    const type = async (selector, value) => act(async () => {
      const input = container.querySelector(selector);
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, value);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    const send = async () => act(async () => {
      container.querySelector('.auth-form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      await new Promise(resolve => setTimeout(resolve, 0));
    });
    await act(async () => { mockAuthCallback('SIGNED_OUT', null); });
    await type('.auth-form input[type="email"]', 'owner@example.test');
    await send();
    await type('input[autocomplete="one-time-code"]', '123456');
    await send();
    expect(document.querySelector('.code-success')).toBeNull();
    // Supabase announces the session before the code request itself returns.
    await act(async () => { mockAuthCallback('SIGNED_IN', session); await new Promise(resolve => setTimeout(resolve, 10)); });
    expect(container.querySelector('.auth-card')).toBeNull();
    expect(container.textContent).toContain('Preparing your secure MOVO space');
    await act(async () => { answer.resolve({ session }); });
    expect(document.querySelector('.code-success')).not.toBeNull();
    expect(container.textContent).toContain('Preparing your secure MOVO space');
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 950)); });
    expect(document.querySelector('.code-success')).toBeNull();
  });

  test.each(['expired','unknown'])('a new device restores the server wallet when upload access is %s',async state=>{
    if(state==='expired')mockGetEntitlements.mockResolvedValue({tier:'free',active:false});
    else mockGetEntitlements.mockRejectedValue(new Error('Store unavailable'));
    getCurrentSession.mockResolvedValue(session);
    const account={id:ACCOUNT,name:'Existing bank',account_type:'bank',currency:'PHP',opening_balance:429.35};
    const deposit={id:'123e4567-e89b-42d3-a456-426614174003',account_id:ACCOUNT,transaction_type:'income',
      occurred_at:new Date().toISOString(),currency:'PHP',amount:80,merchant:'Pay'};
    listAccounts.mockResolvedValue([account]);
    listTransactions.mockResolvedValue([deposit]);
    loadPreferences.mockResolvedValue({prefs:{theme:'dark',accent:'green'},stickers:[],updated_at:'rev-1'});
    try{
      await act(async()=>{mockAuthCallback('SIGNED_IN',session);await new Promise(resolve=>setTimeout(resolve,15));});
      expect(container.querySelector('.bottom-nav')).toBeNull();
      await finishRecovery('.bottom-nav');
      expect(loadOfflineWorkspace(OWNER).working.transactions).toEqual([deposit]);
      expect(container.querySelector('.movo-app.theme-dark')).not.toBeNull();
      await nav(container,'Wallet');
      expect(container.textContent).toContain('₱509.35');
      expect(savePreferencesIfUnchanged).not.toHaveBeenCalled();
    }finally{
      listAccounts.mockResolvedValue([]);listTransactions.mockResolvedValue([]);loadPreferences.mockResolvedValue(null);
    }
  });

  test('with no connection at all, the saved copy shows at once instead of waiting', async () => {
    const working = { financial_accounts: [{ id: ACCOUNT, user_id: OWNER, name: 'Saved bank', account_type: 'bank', currency: 'PHP', opening_balance: 5000 }], transactions: [] };
    saveOfflineWorkspace(OWNER, { version: 2, owner: OWNER, baseline: working, working, dirty: false, lastConfirmedAt: '2026-11-10T00:00:00Z' });
    const online = Object.getOwnPropertyDescriptor(window.navigator, 'onLine');
    Object.defineProperty(window.navigator, 'onLine', { configurable: true, get: () => false });
    try {
      await act(async () => { mockAuthCallback('SIGNED_IN', session); await new Promise(resolve => setTimeout(resolve, 10)); });
      await act(async () => { mockReleaseRecovery(); await new Promise(resolve => setTimeout(resolve, 50)); });
      expect(container.querySelector('.bottom-nav')).not.toBeNull();
    } finally {
      if (online) Object.defineProperty(window.navigator, 'onLine', online); else delete window.navigator.onLine;
    }
  });

  test('an expired offline session cannot open the saved owner copy', async () => {
    const working = { financial_accounts: [{id:ACCOUNT,user_id:OWNER,name:'Private bank'}], transactions:[] };
    saveOfflineWorkspace(OWNER,{version:2,owner:OWNER,baseline:working,working,dirty:false,lastConfirmedAt:'2026-11-10T00:00:00Z'});
    const online = Object.getOwnPropertyDescriptor(window.navigator, 'onLine');
    Object.defineProperty(window.navigator, 'onLine', { configurable:true, get:()=>false });
    try {
      await act(async()=>{ mockAuthCallback('SIGNED_IN',{...session,expires_at:1}); await new Promise(resolve=>setTimeout(resolve,10)); });
      await finishRecovery('.movo-restore button');
      expect(container.querySelector('.bottom-nav')).toBeNull();
      expect(container.textContent).not.toContain('Private bank');
      expect(container.querySelector('.movo-restore button')).not.toBeNull();
    } finally {
      if(online)Object.defineProperty(window.navigator,'onLine',online);
      else delete window.navigator.onLine;
    }
  });

  test('a signed-in user in device mode can open account deletion without a cloud entitlement', async () => {
    const working = { financial_accounts: [], transactions: [] };
    saveOfflineWorkspace(OWNER, { version: 2, owner: OWNER, baseline: working, working, dirty: false, lastConfirmedAt: '2026-11-10T00:00:00Z' });
    // A signed-in local-only client must still reach deletion without a cloud entitlement.
    const online = Object.getOwnPropertyDescriptor(window.navigator, 'onLine');
    Object.defineProperty(window.navigator, 'onLine', { configurable: true, get: () => false });
    try {
    await act(async () => { mockAuthCallback('SIGNED_IN', session); await new Promise(resolve => setTimeout(resolve, 10)); });
    await finishRecovery('.bottom-nav');
    await nav(container, 'Menu');
    await click(container, 'Settings');
    await click(container, 'Delete Account');
    expect(container.querySelector('[aria-label="Type DELETE to confirm"]')).not.toBeNull();
    } finally {
      if (online) Object.defineProperty(window.navigator, 'onLine', online); else delete window.navigator.onLine;
    }
  });

  test('a different owner cannot see another account cache while first cloud load is pending', async () => {
    const working = { financial_accounts: [{ id: ACCOUNT, user_id: OWNER, name: 'Private bank', account_type: 'bank' }], transactions: [] };
    saveOfflineWorkspace(OWNER, { version: 2, owner: OWNER, baseline: working, working, dirty: false, lastConfirmedAt: '2026-11-10T00:00:00Z' });
    await act(async () => { mockAuthCallback('SIGNED_IN', { ...session, user: { id: '623e4567-e89b-42d3-a456-426614174002' } }); await new Promise(resolve => setTimeout(resolve, 10)); });
    await act(async () => { mockReleaseRecovery(); });
    expect(container.querySelector('.movo-session-splash')).not.toBeNull();
    expect(container.textContent).not.toContain('Private bank');
  });

  test('confirms cloud account deletion even if device cleanup fails, then attempts sign-out', async () => {
    act(() => root.unmount());
    seedPreferenceFixture(OWNER, JSON.stringify({ planWelcomeSeen: true, onboarded: true, tutorialSeen: true, cloudSyncEnabled: false }));
    root = createRoot(container);
    await act(async () => { root.render(<App />); });
    await act(async () => { mockAuthCallback('SIGNED_IN', session); await new Promise(resolve => setTimeout(resolve, 10)); });
    await act(async () => { mockReleaseRecovery(); });
    await click(container, 'Settings');
    await click(container, 'Delete Account');

    localStorage.setItem('sb-other-project-auth-token', 'keep');
    deleteMyAccount.mockResolvedValue(true);
    getCurrentSession.mockResolvedValue(session);
    signOut.mockResolvedValue({ localOnly: true });
    removeLocalAttachments.mockRejectedValue(new Error('device_storage_unavailable'));
    const input = container.querySelector('input[aria-label="Type DELETE to confirm"]');
    act(() => {
      Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(input, 'DELETE');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await click(container, 'Delete my account');
    await act(async () => {
      for (let i = 0; i < 100 && !signOut.mock.calls.length; i += 1) {
        await new Promise(resolve => setTimeout(resolve, 10));
      }
    });

    expect(deleteMyAccount).toHaveBeenCalledWith(OWNER);
    expect(signOut).toHaveBeenCalledTimes(1);
    expect(container.querySelector('[role="dialog"]').textContent).toContain('Your MOVO account was deleted.');
    expect(container.querySelector('[role="alert"]').textContent).toContain('Some data may remain on this device.');
    expect(localStorage.getItem('sb-other-project-auth-token')).toBe('keep');
  });
});
