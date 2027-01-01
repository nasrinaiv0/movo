import 'fake-indexeddb/auto';
import { webcrypto } from 'crypto';
import { clearHybridOwner } from './lib/hybridLocalStore';
import { getCustomStickers, replaceCustomStickers } from './lib/stickers';
import { saveLocalAccountQr, getLocalAccountQr } from './lib/accountQrLocalStore';
import { putLocalAttachment, getLocalAttachment } from './lib/localAttachments';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';

if(typeof global.structuredClone!=='function')global.structuredClone=value=>JSON.parse(JSON.stringify(value));
Object.defineProperty(globalThis,'crypto',{value:webcrypto,configurable:true});

const OWNER = '123e4567-e89b-42d3-a456-426614174000';
const ACCOUNT = '123e4567-e89b-42d3-a456-426614174001';
let mockAuthCallback;
const mockLedger=jest.fn(),mockDeletions=jest.fn(),mockReadPulse=jest.fn(),mockEndSession=jest.fn();
let mockContext;
let mockAccountContext;
let mockBudgetContext;
const mockCreateBudget=jest.fn();
let mockTier = 'pro';
jest.mock('./screens/Home', () => {
  const React = require('react');
  const Home = jest.requireActual('./screens/Home').default;
  return { __esModule: true, default: props => { mockContext = props.c; return React.createElement(Home, props); } };
});
jest.mock('./components/AccountSheet', () => {
  const React = require('react');
  const AccountSheet = jest.requireActual('./components/AccountSheet').default;
  return { __esModule: true, default: props => { mockAccountContext = props; return React.createElement(AccountSheet, props); } };
});
jest.mock('./components/Budgets', () => {
  const React = require('react');
  const actual=jest.requireActual('./components/Budgets');
  return { ...actual, BudgetsSheet: props => { mockBudgetContext=props; return React.createElement(actual.BudgetsSheet,props); } };
});
jest.mock('./lib/offlineSyncCloudAdapter', () => ({ ...jest.requireActual('./lib/offlineSyncCloudAdapter'), fetchOfflineSyncCloud: (...args)=>mockLedger(...args) }));
const mockLoadPreferences = jest.fn();
const mockSavePreferences = jest.fn();
const mockClearCloud = jest.fn();
const mockDeleteAccount = jest.fn();
const mockRefreshEntitlement = jest.fn();
const mockGetEntitlements = jest.fn();
jest.mock('./lib/nativePurchases', () => ({
  ...jest.requireActual('./lib/nativePurchases'),
  getStoreEntitlements: (...args) => mockGetEntitlements(...args),
  isNativePurchasePlatform: () => false,
}));
jest.mock('./lib/hybridWorkspaceRecovery', () => ({
  ...jest.requireActual('./lib/hybridWorkspaceRecovery'),
  recoverHybridWorkspace: jest.fn(async () => null),
}));
jest.mock('./lib/liveSessions',()=>({
  ...jest.requireActual('./lib/liveSessions'),
  deviceList:async()=>[],confirmedRemovals:(...args)=>mockDeletions(...args),
  readPulse:(...args)=>mockReadPulse(...args),
}));
jest.mock('./lib/supabaseClient', () => ({
  supabaseConfigured: true,
  supabase: {
    auth: { onAuthStateChange: callback => { mockAuthCallback = callback; return { data: { subscription: { unsubscribe() {} } } }; } },
    storage: { from: () => ({ remove: async () => ({}), upload: async () => ({ error: null }) }) },
  },
}));
jest.mock('./lib/financeRepository', () => ({
  getCurrentSession: async () => null,signOut:(...args)=>mockEndSession(...args),
  listAccounts: async () => [], listTransactions: async () => [],
  listBudgets: async () => [], createBudget:(...args)=>mockCreateBudget(...args), listAutomationInbox: async () => [],
  loadPreferences: (...args) => mockLoadPreferences(...args), savePreferences: (...args) => mockSavePreferences(...args),
  savePreferencesIfUnchanged: (...args) => Promise.resolve(mockSavePreferences(...args)).then(row => row === false ? null : row || { updated_at: 'saved' }),
  deleteAllCloudData: (...args) => mockClearCloud(...args),
  deleteMyAccount: (...args) => mockDeleteAccount(...args),
  purgeArchivedAutomations: async () => null, listArchivedAutomations: async () => [],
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
import { saveOfflineWorkspace } from './lib/offlineWorkspaceStore';
// eslint-disable-next-line import/first
import { recoverHybridWorkspace } from './lib/hybridWorkspaceRecovery';

jest.mock('./lib/usePlanEntitlement', () => ({ usePlanEntitlement: session => ({
  entitlement: session?.user ? { owner: session.user.id, active: true, tier: mockTier, expiresAt: '2099-01-01T00:00:00Z' } : null,
  refreshEntitlement: mockRefreshEntitlement, entitlementReady: !!session?.user,
}) }));
// eslint-disable-next-line import/first
import { LEGACY_PREFERENCES, PREFERENCE_RECOVERY, preferenceScopeKey, readPreferenceScope, savePreferenceScope } from './lib/ownerPreferences';
// eslint-disable-next-line import/first
import * as platform from './lib/platform';
// eslint-disable-next-line import/first
import * as keyVault from './lib/nativeAutomationKey';
global.IS_REACT_ACT_ENVIRONMENT = true;
window.scrollTo = jest.fn();

const click = async (container, name) => {
  const button = Array.from(container.querySelectorAll('button')).find(item => item.getAttribute('aria-label') === name || item.textContent.trim() === name);
  if (!button) throw new Error('Button not found: ' + name);
  await act(async () => { button.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
};
const nav = (container, name) => click(container, name);


describe('account preference isolation through real App auth transitions', () => {
  jest.setTimeout(15000);
  const A = OWNER;
  const B = '123e4567-e89b-42d3-a456-426614174009';
  const setup = { onboarded: true, tutorialSeen: true, planWelcomeSeen: true };
  let root; let container;
  const sessionToken = sessionId => 'eyJhbGciOiJub25lIn0.' + btoa(JSON.stringify({ session_id: sessionId })).replace(/=+$/, '') + '.test';
  const auth = async (owner, token = 'synthetic-' + owner, event = owner ? 'SIGNED_IN' : 'SIGNED_OUT') => {
    mockRefreshEntitlement.mockResolvedValue(owner ? { owner, active: true, tier: 'pro', expiresAt: '2099-01-01T00:00:00Z' } : null);
    await act(async () => {
      mockAuthCallback(event, owner ? { user: { id: owner }, access_token: token, expires_at: Math.floor(Date.now()/1000)+3600 } : null);
      await new Promise(resolve => setTimeout(resolve, 100));
    });
  };
  beforeEach(async () => {
    mockTier = 'pro';
    mockReadPulse.mockReset().mockImplementation(async owner=>({owner,session:'a'.repeat(64),version:null}));
    mockCreateBudget.mockReset();
    mockLedger.mockReset().mockResolvedValue({financial_accounts:[],transactions:[]});
    mockDeletions.mockReset().mockResolvedValue(true);
    mockEndSession.mockReset().mockResolvedValue({localOnly:false});
    localStorage.clear();
    await Promise.all([clearHybridOwner(A), clearHybridOwner(B)]);
    savePreferenceScope(null, { ...setup, profileName: 'Gwen', subscriptions: [{ id: 'guest', name: 'Guest private' }] }, []);
    savePreferenceScope(A, { ...setup, profileName: 'Alice', subscriptions: [{ id: 'a', name: 'Owner A private' }] }, []);
    savePreferenceScope(B, { ...setup, profileName: 'Bob', subscriptions: [{ id: 'b', name: 'Owner B private' }] }, []);
    mockLoadPreferences.mockReset().mockResolvedValue(null);
    mockSavePreferences.mockReset().mockResolvedValue(null);
    mockClearCloud.mockReset().mockResolvedValue(null);
    mockDeleteAccount.mockReset().mockResolvedValue(true);
    recoverHybridWorkspace.mockReset().mockResolvedValue(null);
    container = document.createElement('div'); document.body.appendChild(container);
    root = createRoot(container);
    await act(async () => { root.render(<App />); });
  });
  afterEach(() => { act(() => root.unmount()); container.remove(); localStorage.clear(); });

  const ledger=owner=>({
    financial_accounts:[{id:ACCOUNT,user_id:owner,name:'Verified wallet',account_type:'cash',
      opening_balance:429.35,currency:'PHP',is_archived:false,display_order:0}],
    transactions:[],
  });
  const visibleNav=()=>container.querySelector('.bottom-nav, .side-nav, .fold-nav');
  const settle=()=>act(async()=>{await new Promise(resolve=>setTimeout(resolve,90));});
  const stored=id=>require('./lib/offlineWorkspaceStore').loadOfflineWorkspace(id);

  test('a failed first read never creates a fake zero workspace and retry restores the ledger',async()=>{
    // A fixed pause can end while IndexedDB is still restoring the account on CI.
    // Wait for the actual transition, with a bound for a stuck startup.
    const until = async ready => {
      const deadline = Date.now() + 4000;
      while (!ready() && Date.now() < deadline) await settle();
    };
    mockReadPulse.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await auth(A);
    await until(() => container.querySelector('.movo-restore'));
    expect(visibleNav()).toBeNull();
    expect(container.querySelector('.movo-restore')).not.toBeNull();
    expect(container.querySelector('.home-hero')).toBeNull();
    expect(stored(A)).toBeNull();
    let releaseLedger;
    mockLedger.mockImplementationOnce(() => new Promise(resolve => { releaseLedger = resolve; }));
    await click(container, 'Try again');
    await until(() => releaseLedger);
    expect(releaseLedger).toEqual(expect.any(Function));
    expect(visibleNav()).toBeNull();
    expect(stored(A)).toBeNull();
    await act(async () => { releaseLedger(ledger(A)); });
    await until(visibleNav);
    expect(visibleNav()).not.toBeNull();
    expect(stored(A).working.financial_accounts[0].opening_balance).toBe(429.35);
  });
  test('bill creation during hydration retries a full snapshot only for the same session',async()=>{
    const changed={owner:A,session:'a'.repeat(64),version:ACCOUNT};
    mockReadPulse.mockResolvedValueOnce({...changed,version:null}).mockResolvedValue(changed);
    mockLedger.mockResolvedValueOnce({financial_accounts:[],transactions:[]}).mockResolvedValue(ledger(A));
    await auth(A);await settle();
    expect(visibleNav()).not.toBeNull();
    expect(mockLedger).toHaveBeenCalledTimes(2);
    expect(stored(A).working.financial_accounts[0].opening_balance).toBe(429.35);
  });
  test('a changed session during the first cloud read never commits even for the same owner',async()=>{
    mockReadPulse.mockResolvedValueOnce({owner:A,session:'a'.repeat(64),version:null})
      .mockResolvedValue({owner:A,session:'b'.repeat(64),version:null});
    mockLedger.mockResolvedValue(ledger(A));
    await auth(A);
    expect(visibleNav()).toBeNull();expect(stored(A)).toBeNull();
    expect(mockLedger).toHaveBeenCalledTimes(1);
  });
  test('a fresh installation rejects duplicate transaction identifiers before opening the dashboard',async()=>{
    const copy=ledger(A);
    copy.transactions=[{id:ACCOUNT,user_id:A},{id:ACCOUNT,user_id:A}];
    mockLedger.mockResolvedValue(copy);
    await auth(A);
    expect(visibleNav()).toBeNull();expect(stored(A)).toBeNull();
  });
  test.each(['local','global'])('sign-out requires confirmation and sends only the requested %s scope',async scope=>{
    mockLedger.mockResolvedValue(ledger(A));
    await auth(A);await settle();
    let finish;
    mockEndSession.mockImplementation(()=>new Promise(done=>{finish=done;}));
    await act(async()=>{mockContext.signOutNow(scope);});
    expect(mockEndSession).not.toHaveBeenCalled();
    await act(async()=>document.querySelector('.confirm-accept').click());
    expect(mockEndSession).toHaveBeenCalledWith({scope});
    expect(visibleNav()).toBeNull();
    await act(async()=>finish({localOnly:false}));
    expect(visibleNav()).toBeNull();
    expect(stored(A).working.financial_accounts).toEqual(ledger(A).financial_accounts);
  });
  test('a new provider login for the same owner cancels the old logout confirmation', async () => {
    mockLedger.mockResolvedValue(ledger(A));
    await auth(A, sessionToken('123e4567-e89b-42d3-a456-426614174050')); await settle();
    await act(async () => { mockContext.signOutNow('global'); });
    expect(document.querySelector('.confirm-accept')).not.toBeNull();
    await auth(A, sessionToken('123e4567-e89b-42d3-a456-426614174051'));
    expect(document.querySelector('.confirm-accept')).toBeNull();
    expect(mockEndSession).not.toHaveBeenCalled();
  });
  test('a delayed local account save cannot project A financial records into B', async () => {
    savePreferenceScope(A,{...setup,cloudSyncEnabled:false},[]);
    savePreferenceScope(B,{...setup,cloudSyncEnabled:false},[]);
    await auth(A);
    await act(async () => mockContext.setSheet({name:'account',type:'bank'}));
    await act(async () => mockAccountContext.setForm(cur=>({...cur,institution_name:'Only owner A secret bank',opening_balance:'234.56'})));
    const recovery = require('./lib/hybridWorkspaceRecovery');
    const actual = jest.requireActual('./lib/hybridWorkspaceRecovery').persistHybridLocalRows;
    let resume;
    const delay = jest.spyOn(recovery, 'persistHybridLocalRows').mockImplementation((...args)=>new Promise(resolve=>{
      resume=()=>actual(...args).then(resolve);
    }));
    let save;
    try {
      await act(async()=>{save=mockAccountContext.onSave({preventDefault(){}});});
      expect(resume).toEqual(expect.any(Function));
      await auth(B);
      await act(async()=>{await resume();await save;});
      expect(mockContext.accountsView.some(a=>a.name==='Only owner A secret bank')).toBe(false);
      expect(stored(B).working.financial_accounts).toEqual([]);
      expect(stored(A).working.financial_accounts.some(a=>a.name==='Only owner A secret bank')).toBe(true);
    }finally{delay.mockRestore();}
  });
  test('a delayed cloud budget save cannot enter the replacement owner dashboard', async () => {
    mockLedger.mockImplementation(async owner=>ledger(owner));
    await auth(A); await settle();
    await act(async()=>mockContext.openBudgets());
    let finish;
    mockCreateBudget.mockImplementation(()=>new Promise(resolve=>{finish=resolve;}));
    let save;
    await act(async()=>{save=mockBudgetContext.onSaveBudget({category:'food:groceries',monthly_limit:12345});});
    expect(finish).toEqual(expect.any(Function));
    await auth(B); await settle();
    await act(async()=>{finish({id:'old-owner-budget',user_id:A,category:'food:groceries',monthly_limit:12345,currency:'PHP'});await save;});
    expect(mockContext.budgetList.some(b=>b.id==='old-owner-budget')).toBe(false);
  });
  test('a confirmed local preference edit persists its merge ancestor before any later hydration', async () => {
    mockLedger.mockResolvedValue(ledger(A));
    mockLoadPreferences.mockResolvedValue({prefs:{subscriptions:[]},stickers:[],updated_at:'rev-1'});
    mockSavePreferences.mockResolvedValue({updated_at:'rev-2'});
    await auth(A); await settle();
    await act(async()=>mockContext.setPref('subscriptions',[{id:'new-sub',name:'New subscription'}]));
    await act(async()=>{await new Promise(resolve=>setTimeout(resolve,1700));});
    expect(mockSavePreferences).toHaveBeenCalled();
    expect(stored(A).preferenceBase.subscriptions).toEqual([{id:'new-sub',name:'New subscription'}]);
    expect(readPreferenceScope(setup,A).sync.base.subscriptions).toEqual([{id:'new-sub',name:'New subscription'}]);
    // Close the app without another ledger hydration; a second device deletes
    // the subscription before this one reopens.
    await act(async()=>root.unmount());
    mockLoadPreferences.mockResolvedValue({prefs:{subscriptions:[]},stickers:[],updated_at:'rev-3'});
    mockSavePreferences.mockClear();
    root=createRoot(container);
    await act(async()=>root.render(<App/>));
    await auth(A); await settle();
    expect(mockContext.prefs.subscriptions).toEqual([]);
    await act(async()=>{await new Promise(resolve=>setTimeout(resolve,1700));});
    expect(mockSavePreferences).not.toHaveBeenCalledWith(A,expect.objectContaining({subscriptions:expect.arrayContaining([expect.objectContaining({id:'new-sub'})])}),expect.anything(),expect.anything());
  });
  const artwork = id => ({ id, src: 'data:image/png;base64,YQ==', name: id, custom: true });
  test('sticker changes merge against the latest server row, including concurrent removals and a restart', async () => {
    const old = artwork('old'), local = artwork('local'), other = artwork('other');
    mockLedger.mockResolvedValue(ledger(A));
    mockLoadPreferences.mockResolvedValue({ prefs: setup, stickers: [old], updated_at: 'rev-1' });
    await auth(A); await settle();
    expect(getCustomStickers()).toEqual([old]);
    mockLoadPreferences.mockResolvedValue({ prefs: setup, stickers: [other], updated_at: 'rev-2' });
    mockSavePreferences.mockResolvedValue({ updated_at: 'rev-3' });
    act(() => { replaceCustomStickers([local, old]); });
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 1750)); });
    expect(mockSavePreferences).toHaveBeenCalledWith(A, expect.any(Object), [local, other], 'rev-2');
    expect(getCustomStickers()).toEqual([local, other]);
    const durable = readPreferenceScope(setup, A);
    expect(durable.stickers).toEqual([local, other]);
    expect(durable.confirmed.stickerIds).toEqual(['local', 'other']);
    expect(JSON.stringify(durable.confirmed)).not.toContain('data:image');
    await act(async () => root.unmount());
    mockLoadPreferences.mockResolvedValue({ prefs: setup, stickers: [], updated_at: 'rev-4' });
    root = createRoot(container);
    await act(async () => root.render(<App />));
    await auth(A); await settle();
    expect(getCustomStickers()).toEqual([]);
    expect(readPreferenceScope(setup, A).stickers).toEqual([]);
  });
  test('a losing sticker write retries against the competing revision without replacing its artwork', async () => {
    mockLedger.mockResolvedValue(ledger(A));
    const local = artwork('local'), other = artwork('other');
    const first = { prefs: setup, stickers: [], updated_at: 'rev-1' };
    mockLoadPreferences.mockResolvedValue(first);
    await auth(A); await settle();
    mockLoadPreferences.mockResolvedValueOnce(first).mockResolvedValue({ ...first, stickers: [other], updated_at: 'rev-2' });
    mockSavePreferences.mockResolvedValueOnce(false).mockResolvedValue({ updated_at: 'rev-3' });
    act(() => { replaceCustomStickers([local]); });
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 1750)); });
    expect(mockSavePreferences).toHaveBeenNthCalledWith(1, A, expect.any(Object), [local], 'rev-1');
    expect(mockSavePreferences).toHaveBeenNthCalledWith(2, A, expect.any(Object), [local, other], 'rev-2');
    expect(readPreferenceScope(setup, A).stickers).toEqual([local, other]);
  });
  test('a library larger than the former limit is preserved across owner changes', async () => {
    const local = artwork('local');
    const remote = Array.from({ length: 40 }, (_, i) => artwork('remote-' + i));
    savePreferenceScope(A, setup, [local]);
    mockLedger.mockResolvedValue(ledger(A));
    mockLoadPreferences.mockResolvedValue({ prefs: setup, stickers: remote, updated_at: 'rev-1' });
    await auth(A); await settle();
    expect(getCustomStickers()).toEqual([local, ...remote]);
    expect(readPreferenceScope(setup, A).stickers).toEqual([local, ...remote]);
    mockLoadPreferences.mockResolvedValue(null);
    mockLedger.mockResolvedValue(ledger(B));
    await auth(B); await settle();
    expect(getCustomStickers()).toEqual([]);
    expect(readPreferenceScope(setup, A).stickers).toHaveLength(41);
  });
  test('a sticker added during a preference write survives its acknowledgement and owner switches', async () => {
    const first = artwork('first'), second = artwork('second'), other = artwork('remote');
    mockLedger.mockResolvedValue(ledger(A));
    mockLoadPreferences.mockResolvedValue({ prefs: setup, stickers: [], updated_at: 'rev-1' });
    let finish;
    mockSavePreferences.mockImplementation(() => new Promise(resolve => { finish = resolve; }));
    await auth(A); await settle();
    mockLoadPreferences.mockResolvedValue({ prefs: setup, stickers: [other], updated_at: 'rev-2' });
    act(() => { replaceCustomStickers([first]); });
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 1750)); });
    expect(finish).toEqual(expect.any(Function));
    await act(async () => {
      replaceCustomStickers([second, first]);
      finish({ updated_at: 'rev-3' });
    });
    expect(readPreferenceScope(setup, A).stickers).toEqual([second, first, other]);
    mockLoadPreferences.mockResolvedValue(null);
    mockLedger.mockResolvedValue(ledger(B));
    await auth(B); await settle();
    expect(getCustomStickers()).toEqual([]);
    expect(readPreferenceScope(setup, B).stickers).toEqual([]);
  });
  test('CAS acknowledgement preserves a simultaneous unsent preference edit in durable working values', async () => {
    mockLedger.mockResolvedValue(ledger(A));
    mockLoadPreferences.mockResolvedValue({prefs:{subscriptions:[]},stickers:[],updated_at:'rev-1'});
    let finish;
    mockSavePreferences.mockImplementation(()=>new Promise(resolve=>{finish=resolve;}));
    await auth(A); await settle();
    await act(async()=>mockContext.setPref('subscriptions',[{id:'first',name:'First'}]));
    await act(async()=>{await new Promise(resolve=>setTimeout(resolve,1700));});
    expect(finish).toEqual(expect.any(Function));
    await act(async()=>{
      mockContext.setPref('subscriptions',[{id:'first',name:'First'},{id:'second',name:'Unsent edit'}]);
      finish({updated_at:'rev-2'});
      await new Promise(resolve=>setTimeout(resolve,15));
      const durable=readPreferenceScope(setup,A);
      expect(durable.sync.base.subscriptions.map(x=>x.id)).toEqual(['first']);
      expect(durable.prefs.subscriptions.map(x=>x.id)).toEqual(['first','second']);
    });
  });
  test('a newer remote preference revision read during CAS is not lost behind an unchanged ledger marker', async () => {
    mockLedger.mockResolvedValue(ledger(A));
    mockLoadPreferences.mockResolvedValue({prefs:{subscriptions:[]},stickers:[],updated_at:'rev-1'});
    let finish;
    mockSavePreferences.mockImplementation(()=>new Promise(resolve=>{finish=resolve;}));
    await auth(A); await settle();
    const first={id:'first',name:'First'}, other={id:'other',name:'Other device'};
    await act(async()=>mockContext.setPref('subscriptions',[first]));
    await act(async()=>{await new Promise(resolve=>setTimeout(resolve,1700));});
    expect(finish).toEqual(expect.any(Function));
    mockLoadPreferences.mockResolvedValue({prefs:{subscriptions:[first,other]},stickers:[],updated_at:'rev-3'});
    mockReadPulse.mockResolvedValue({owner:A,session:'a'.repeat(64),version:ACCOUNT});
    const before=mockLoadPreferences.mock.calls.length;
    await act(async()=>window.dispatchEvent(new Event('focus')));await settle();
    expect(mockLoadPreferences.mock.calls.length).toBeGreaterThan(before);
    await act(async()=>finish({updated_at:'rev-2'}));
    await settle();await settle();
    expect(mockContext.prefs.subscriptions.map(x=>x.id)).toEqual(['first','other']);
    expect(readPreferenceScope(setup,A).sync.updatedAt).toBe('rev-3');
  });
  test('a pending session or preference read cannot expose the previous dashboard',async()=>{
    let release;
    mockLoadPreferences.mockImplementationOnce(()=>new Promise(done=>{release=done;}));
    await auth(A);
    expect(visibleNav()).toBeNull();
    expect(container.textContent).not.toContain('Gwen');
    await auth(B);
    expect(container.textContent).toContain('Bob');
    await act(async()=>release({prefs:{profileName:'Private A'}}));
    expect(container.textContent).not.toContain('Private A');
    expect(stored(A)).toBeNull();
    expect(stored(B).owner).toBe(B);
  });
  test('repeated sign-in restores the exact owner and refuses an unproved empty result',async()=>{
    mockLedger.mockResolvedValueOnce(ledger(A));
    await auth(A);await auth(null);
    expect(visibleNav()).toBeNull();
    expect(stored(A).working.financial_accounts[0].opening_balance).toBe(429.35);
    mockDeletions.mockResolvedValue(false);
    await auth(A);
    expect(mockDeletions).toHaveBeenCalledWith(A,[expect.objectContaining({group:'financial_accounts',id:ACCOUNT})]);
    expect(stored(A).working.financial_accounts[0].opening_balance).toBe(429.35);
    expect(mockContext.accountsView[0].name).toBe('Verified wallet');
    expect(mockContext.cloudMode).toBe(false);
  });
  test('a server revocation closes the sheet and navigation and stops protected work without deleting data',async()=>{
    mockLedger.mockResolvedValue(ledger(A));
    await auth(A);await settle();
    expect(visibleNav()).not.toBeNull();
    await act(async()=>mockContext.setSheet({name:'quickAdd'}));
    expect(document.querySelector('.quick-add-option')).not.toBeNull();
    mockReadPulse.mockRejectedValue({code:'PT401'});
    await act(async()=>window.dispatchEvent(new Event('online')));await settle();
    expect(visibleNav()).toBeNull();
    expect(container.querySelector('.auth-card')).not.toBeNull();
    expect(document.querySelector('.quick-add-option')).toBeNull();
    expect(container.textContent).not.toContain('Alice');
    expect(mockEndSession).toHaveBeenCalledTimes(1);
    expect(stored(A).working.financial_accounts).toEqual(ledger(A).financial_accounts);
    const before=mockReadPulse.mock.calls.length;
    await act(async()=>window.dispatchEvent(new Event('focus')));await settle();
    expect(mockReadPulse).toHaveBeenCalledTimes(before);
  });
  test('foreground sync checks an unchanged marker without downloading the ledger, then pulls a newer one once',async()=>{
    mockLedger.mockResolvedValue(ledger(A));
    await auth(A);await settle();
    const before=mockLedger.mock.calls.length;
    await act(async()=>window.dispatchEvent(new Event('focus')));await settle();
    expect(mockLedger).toHaveBeenCalledTimes(before);
    mockReadPulse.mockResolvedValue({owner:A,session:'a'.repeat(64),version:ACCOUNT});
    const newer=ledger(A);newer.financial_accounts[0].opening_balance=500;
    mockLedger.mockResolvedValue(newer);
    await act(async()=>{window.dispatchEvent(new Event('online'));window.dispatchEvent(new Event('focus'));});
    await settle();await settle();
    expect(mockLedger).toHaveBeenCalledTimes(before+1);
    expect(stored(A).working.financial_accounts[0].opening_balance).toBe(500);
  });
  test('a session with owner A cannot commit the results of an in-flight replacement after B logs in',async()=>{
    let release;
    mockLedger.mockImplementationOnce(()=>new Promise(done=>{release=done;}));
    await auth(A);
    expect(visibleNav()).toBeNull();
    await auth(B);await settle();
    await act(async()=>release(ledger(A)));
    expect(stored(A)).toBeNull();
    expect(stored(B).working.financial_accounts).toEqual([]);
    expect(mockContext.session.user.id).toBe(B);
    expect(visibleNav()).not.toBeNull();
  });

  test('returning accounts wait for their own saved agreement and new accounts must accept separately', async () => {
    const { LEGAL_ACCEPTANCE_DATE, LEGAL_VERSION } = require('./lib/legalVersion');
    window.__MOVO_SETUP_GATE__ = true;
    try {
      let finishLookup;
      mockLoadPreferences.mockReturnValueOnce(new Promise(resolve => { finishLookup = resolve; }));
      await auth(A);
      expect(mockLoadPreferences).toHaveBeenCalledWith(A);
      expect(container.querySelector('.setup-agreement, .movo-film, .movo-intro')).toBeNull();
      await act(async () => finishLookup({ prefs: { ...setup, legalAccepted: LEGAL_ACCEPTANCE_DATE,
        legalAcceptedRevision: LEGAL_VERSION, legalAcceptedAt: '2026-12-08T00:00:00.000Z' } }));
      expect(container.querySelector('.setup-agreement, .movo-film')).toBeNull();
      expect(readPreferenceScope({}, A).prefs.legalAcceptedRevision).toBe(LEGAL_VERSION);
      expect(container.querySelector('.bottom-nav.is-locked')).toBeNull();
      await auth(B);
      expect(container.querySelector('.setup-agreement')).not.toBeNull();
      expect(container.querySelector('.setup-agreement-check input').checked).toBe(false);
      act(() => container.querySelector('.setup-agreement-check input').click());
      act(() => container.querySelector('.setup-agreement-accept').click());
      expect(readPreferenceScope({}, B).prefs.legalAcceptedRevision).toBe(LEGAL_VERSION);
      expect(readPreferenceScope({}, null).prefs.legalAcceptedRevision).toBeFalsy();
      await auth(A);
      expect(container.querySelector('.setup-agreement')).toBeNull();
      expect(readPreferenceScope({}, A).prefs.legalAcceptedAt).toBe('2026-12-08T00:00:00.000Z');
    } finally { delete window.__MOVO_SETUP_GATE__; }
  });

  test('a damaged preference record keeps Home hidden until setup can read that account', async () => {
    window.__MOVO_SETUP_GATE__ = true;
    try {
      localStorage.setItem(preferenceScopeKey(B), '{');
      await auth(B);
      expect(container.querySelector('.storage-warning .retry-save')).not.toBeNull();
      expect(container.querySelector('.movo-film, .movo-intro, .setup-agreement, main.screen .home-header')).toBeNull();
      localStorage.removeItem(preferenceScopeKey(B));
      await act(async () => container.querySelector('.storage-warning .retry-save').click());
      expect(container.querySelector('.setup-agreement-check input')?.checked).toBe(false);
    } finally { delete window.__MOVO_SETUP_GATE__; }
  });

  test('guest and owner lists stay isolated across A to B to signed-out to A', async () => {
    for (const owner of [A, B, null, A]) {
      await auth(owner);
      if(!owner){
        expect(container.querySelector('.auth-card')).not.toBeNull();
        expect(container.querySelector('.bottom-nav, .side-nav')).toBeNull();
        expect(container.textContent).not.toContain('Bob');
        const checkbox=container.querySelector('.auth-card input[type=checkbox]');
        if(checkbox&&!checkbox.checked)await act(async()=>checkbox.click());
        await click(container,'Continue with this device only');
      }
      expect(container.textContent).toContain(owner === A ? 'Alice' : owner === B ? 'Bob' : 'Gwen');
      const saved = readPreferenceScope({}, owner);
      expect(saved.prefs.subscriptions.map(item => item.id)).toEqual([owner === A ? 'a' : owner === B ? 'b' : 'guest']);
    }
    expect(readPreferenceScope({}, B).prefs.subscriptions.map(item => item.id)).toEqual(['b']);
  });

  test.each([null, A])('a backup paused on a receipt for owner %s cannot publish after an account switch', async owner => {
    if (owner) await auth(owner);
    let releaseReceipt;
    const receipt = jest.spyOn(require('./lib/localAttachments'), 'putLocalAttachment')
      .mockImplementation(() => new Promise(resolve => { releaseReceipt = resolve; }));
    const backup = {
      accounts: [{ id: 'old-account', name: 'Guest backup private', account_type: 'cash', currency: 'PHP', opening_balance: 10 }],
      transactions: [{ id: 'old-tx', merchant: 'Guest backup private', amount: 1, type: 'expense', account_id: 'old-account', date: '2026-11-21', receipt_path: 'receipt.png' }],
      tables: {}, attachments: [
        { path: 'receipt.png', dataUrl: 'data:image/png;base64,aGVsbG8=' },
        { path: 'sticker:private-backup', dataUrl: 'data:image/png;base64,aGVsbG8=' },
      ],
    };
    let outcome;
    try {
      await act(async () => { outcome = mockContext.saveFinanceBackupRecords(backup).then(() => 'saved', error => error.message); });
      expect(releaseReceipt).toEqual(expect.any(Function));
      await auth(B);
      const b = localStorage.getItem(preferenceScopeKey(B));
      await act(async () => { releaseReceipt('local-receipt-audit'); await outcome; });
      expect(await outcome).toBe('Could not save. Please try again.');
      expect(container.textContent).not.toContain('Guest backup private');
      expect(localStorage.getItem(preferenceScopeKey(B))).toBe(b);
      expect(require('./lib/localFinanceStore').loadLocalAccounts()).toEqual([]);
      expect(require('./lib/stickers').getCustomStickers().some(item => item.id === 'private-backup')).toBe(false);
    } finally { receipt.mockRestore(); }
  });

  test('a stale backup action is rejected after switching accounts before it starts', async () => {
    const save = mockContext.saveFinanceBackupRecords;
    await auth(B);
    await expect(save({ accounts: [], transactions: [], tables: {}, attachments: [] }))
      .rejects.toThrow('Could not save. Please try again.');
  });

  test('a failed settings write retries while the screen stays idle and preserves a remote edit',async()=>{
    let cloud={prefs:{theme:'dark',accent:'green'},stickers:[],updated_at:'2026-12-10T09:00:00.000001Z'};
    mockLoadPreferences.mockImplementation(async()=>cloud);
    mockSavePreferences.mockImplementationOnce(async()=>{
      cloud={...cloud,prefs:{...cloud.prefs,accent:'sky'},updated_at:'2026-12-10T09:00:00.000002Z'};
      throw TypeError('Failed to fetch');
    }).mockImplementation(async(owner,prefs,art,stamp)=>{
      if(stamp!==cloud.updated_at)return null;
      cloud={prefs,stickers:art||cloud.stickers,updated_at:'2026-12-10T09:00:00.000003Z'};
      return {updated_at:cloud.updated_at};
    });
    await auth(A);
    await act(async()=>{mockContext.setPref('theme','light');});
    await act(async()=>{await new Promise(done=>setTimeout(done,1050));});
    expect(mockSavePreferences).toHaveBeenCalledTimes(1);
    expect(container.textContent).toContain('Cloud sync will retry automatically');
    await act(async()=>{await new Promise(done=>setTimeout(done,2750));});
    await act(async()=>{await new Promise(done=>setTimeout(done,1000));});
    expect(mockSavePreferences).toHaveBeenCalledTimes(2);
    expect(cloud.prefs).toMatchObject({theme:'light',accent:'sky'});
    expect(readPreferenceScope({},A).prefs).toMatchObject({theme:'light',accent:'sky'});
    expect(container.textContent).not.toContain('Cloud sync will retry automatically');
  },15000);

  test('an A response released after B signs in cannot enter B view or upload', async () => {
    let releaseA;
    mockLoadPreferences.mockImplementation(owner => owner === A
      ? new Promise(resolve => { releaseA = resolve; }) : Promise.resolve({ prefs: { subscriptions: [{ id: 'b-cloud' }] },stickers:[],updated_at:'2026-12-10T10:00:00.000001Z' }));
    await auth(A);
    expect(mockLoadPreferences).toHaveBeenCalledWith(A);
    await auth(B);
    await act(async () => {
      releaseA({ prefs: { subscriptions: [{ id: 'late-a-secret' }] }, stickers: [] });
      await new Promise(resolve => setTimeout(resolve, 1700));
    });
    const savedB = readPreferenceScope({}, B);
    expect(savedB.prefs.subscriptions.map(item => item.id)).toEqual(['b-cloud', 'b']);
    const bWrites = mockSavePreferences.mock.calls.filter(([owner]) => owner === B);
    expect(bWrites.length).toBeGreaterThan(0);
    expect(JSON.stringify(bWrites)).not.toContain('late-a-secret');
    expect(JSON.stringify(bWrites)).not.toContain('Guest private');
    expect(container.textContent).not.toContain('late-a-secret');
  });
  test('a corrupt owner snapshot blocks preference merge/upload and never inherits the previous account', async () => {
    await auth(A);
    localStorage.setItem(preferenceScopeKey(B), '{');
    const survivingArtwork = '[{"id":"recoverable-art","src":"data:image/png;base64,AA=="}]';
    localStorage.setItem('movo.customStickers.v1', survivingArtwork);
    mockLoadPreferences.mockClear(); mockSavePreferences.mockClear();
    await auth(B);
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 1700)); });
    expect(container.textContent).not.toContain('Alice');
    expect(localStorage.getItem(preferenceScopeKey(B))).toBe('{');
    expect(localStorage.getItem('movo.customStickers.v1')).toBe(survivingArtwork);
    expect(mockLoadPreferences).not.toHaveBeenCalledWith(B);
    expect(mockSavePreferences.mock.calls.filter(([owner]) => owner === B)).toEqual([]);
  });

  const submitClear = async (name = 'clear', { pending = false } = {}) => {
    await act(async () => { if (name === 'deleteAccount') mockContext.openDeleteAccount(); else mockContext.setSheet({ name }); });
    const input = container.querySelector('input[aria-label="Type DELETE to confirm"]');
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, 'DELETE');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => {
      container.querySelector('[role="dialog"] form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    // Account-switch tests deliberately hold their cleanup promises open.
    if (pending || name === 'deleteAccount') return;
    // Cloud and IndexedDB cleanup may still be running after a fixed delay.
    // Check the UI result before asserting on any owner's stored preferences.
    const deadline = Date.now() + 4000;
    while (!container.textContent.includes('Records cleared.') &&
           !container.textContent.includes('Some records could not be cleared.')) {
      if (Date.now() >= deadline) throw new Error('Clear records did not finish');
      await act(async () => { await new Promise(resolve => setTimeout(resolve, 25)); });
    }
  };

  test('a stale deletion opener cannot be reused after returning to the same account', async () => {
    await auth(A);
    const staleOpen = mockContext.openDeleteAccount;
    await auth(B);
    await auth(A);
    await act(async () => { staleOpen(); });
    const input = container.querySelector('input[aria-label="Type DELETE to confirm"]');
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, 'DELETE');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => {
      container.querySelector('[role="dialog"] form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    expect(mockDeleteAccount).not.toHaveBeenCalled();
    expect(container.textContent).toContain('The signed-in account changed.');
  });

  test('clearing B preserves A, guest and unassigned preference recovery copies', async () => {
    await auth(B);
    const a = localStorage.getItem(preferenceScopeKey(A));
    const guest = localStorage.getItem(preferenceScopeKey(null));
    const recovery = '[{"preferences":"synthetic-unassigned","stickers":null}]';
    localStorage.setItem(PREFERENCE_RECOVERY, recovery);
    localStorage.setItem('movo.preferences.recovery.pending.v1', 'true');
    await submitClear();
    expect(mockClearCloud).toHaveBeenCalledWith(B);
    expect(localStorage.getItem(preferenceScopeKey(A))).toBe(a);
    expect(localStorage.getItem(preferenceScopeKey(null))).toBe(guest);
    expect(localStorage.getItem(PREFERENCE_RECOVERY)).toBe(recovery);
    expect(localStorage.getItem('movo.preferences.recovery.pending.v1')).toBe('true');
    expect(readPreferenceScope({}, B).prefs.subscriptions).toEqual([]);
  });

  test('clearing B preserves foreign wallets, offline workspaces, chats and files', async () => {
    await auth(B);
    const ownAccount = '123e4567-e89b-42d3-a456-426614174010';
    const ownReceipt = 'localreceipt:synthetic-b';
    const otherReceipt = 'localreceipt:synthetic-a';
    const otherWorkspace = JSON.stringify({ synthetic: 'pending A records' });
    const guestAccounts = '[{"id":"guest-cash","name":"Guest cash","account_type":"cash","opening_balance":100}]';
    const guestTransactions = '[{"id":"guest-tx","account_id":"guest-cash","merchant":"Guest private","amount":5,"transaction_type":"expense","occurred_at":"2026-11-20T09:00:00Z"}]';
    localStorage.setItem('movo.local.accounts.v1', guestAccounts);
    localStorage.setItem('movo.local.transactions.v1', guestTransactions);
    localStorage.setItem('movo.offline.workspace.v2.' + A, otherWorkspace);
    localStorage.setItem('movo.chatHistory.v1:user.' + A + ':thread:turn', 'synthetic-sealed-a-chat');
    localStorage.setItem('movo.readCache.v1:' + A + ':loans', 'synthetic-sealed-a-loans');
    localStorage.setItem('movo.ai.ack.v1.' + A, '1');
    localStorage.setItem('movo.profile-photo.v1.' + A, 'synthetic-a-photo');
    localStorage.setItem('movo.chatHistory.v1:user.' + B + ':thread:turn', 'synthetic-b-chat');
    sessionStorage.setItem('movo.ai.active.v1.user.' + A + '.device', 'synthetic-a-active');
    sessionStorage.setItem('movo.ai.active.v1.user.' + B + '.device', 'synthetic-b-active');
    saveOfflineWorkspace(B, { baseline: { financial_accounts: [], transactions: [] }, working: {
      financial_accounts: [{ id: ownAccount, name: 'B cash', account_type: 'cash', user_id: B }],
      transactions: [{ id: '123e4567-e89b-42d3-a456-426614174011', account_id: ownAccount, user_id: B, receipt_path: ownReceipt }],
    } });
    await putLocalAttachment(new File(['a'], 'a.png', { type: 'image/png' }), otherReceipt);
    await putLocalAttachment(new File(['b'], 'b.png', { type: 'image/png' }), ownReceipt);
    const image = 'data:image/png;base64,iVBORw0KGgo=';
    await saveLocalAccountQr(A + ':account-a', image);
    await saveLocalAccountQr(B + ':' + ownAccount, image);
    await submitClear();
    expect(localStorage.getItem('movo.local.accounts.v1')).toBe(guestAccounts);
    expect(localStorage.getItem('movo.local.transactions.v1')).toBe(guestTransactions);
    expect(localStorage.getItem('movo.offline.workspace.v2.' + A)).toBe(otherWorkspace);
    expect(localStorage.getItem('movo.chatHistory.v1:user.' + A + ':thread:turn')).toBe('synthetic-sealed-a-chat');
    expect(localStorage.getItem('movo.readCache.v1:' + A + ':loans')).toBe('synthetic-sealed-a-loans');
    expect(localStorage.getItem('movo.ai.ack.v1.' + A)).toBe('1');
    expect(localStorage.getItem('movo.profile-photo.v1.' + A)).toBe('synthetic-a-photo');
    expect(localStorage.getItem('movo.chatHistory.v1:user.' + B + ':thread:turn')).toBeNull();
    expect(sessionStorage.getItem('movo.ai.active.v1.user.' + A + '.device')).toBe('synthetic-a-active');
    expect(sessionStorage.getItem('movo.ai.active.v1.user.' + B + '.device')).toBeNull();
    expect(await getLocalAttachment(otherReceipt)).not.toBeNull();
    expect(await getLocalAttachment(ownReceipt)).toBeNull();
    expect(await getLocalAccountQr(A + ':account-a')).toBe(image);
    expect(await getLocalAccountQr(B + ':' + ownAccount)).toBeNull();
  });

  test('a file cleanup failure is reported and retains preferences for a safe retry', async () => {
    await auth(B);
    const cleanup = jest.spyOn(require('./lib/localAttachments'), 'removeLocalAttachments')
      .mockRejectedValue(new Error('synthetic storage failure'));
    try {
      await submitClear();
      expect(container.textContent).toContain('Some records could not be cleared.');
      expect(container.textContent).not.toContain('Records cleared.');
      expect(readPreferenceScope({}, B).prefs.subscriptions.map(item => item.id)).toEqual(['b']);
    } finally { cleanup.mockRestore(); }
    await submitClear();
    expect(container.textContent).toContain('Records cleared.');
    expect(readPreferenceScope({}, B).prefs.subscriptions).toEqual([]);
  });

  test('a clear request started by A cannot reset B after an account switch', async () => {
    let releaseClear;
    mockClearCloud.mockImplementation(() => new Promise(resolve => { releaseClear = resolve; }));
    await auth(A);
    await submitClear('clear', { pending: true });
    expect(releaseClear).toEqual(expect.any(Function));
    await auth(B);
    const b = localStorage.getItem(preferenceScopeKey(B));
    await act(async () => { releaseClear(); await new Promise(resolve => setTimeout(resolve, 100)); });
    expect(localStorage.getItem(preferenceScopeKey(B))).toBe(b);
    expect(container.textContent).toContain('Bob');
  });

  test('an account deletion response for A cannot erase B device preferences', async () => {
    let releaseDeletion;
    mockDeleteAccount.mockImplementation(() => new Promise(resolve => { releaseDeletion = resolve; }));
    await auth(A);
    await submitClear('deleteAccount');
    expect(mockDeleteAccount).toHaveBeenCalledWith(A);
    await auth(B);
    const b = localStorage.getItem(preferenceScopeKey(B));
    await act(async () => { releaseDeletion(true); await new Promise(resolve => setTimeout(resolve, 100)); });
    expect(localStorage.getItem(preferenceScopeKey(B))).toBe(b);
    expect(container.textContent).toContain('Bob');
  });

  test('a switch during A device cleanup leaves B preferences usable', async () => {
    await auth(A);
    let releaseCleanup;
    const cleanup = jest.spyOn(require('./lib/hybridLocalStore'), 'clearHybridOwner')
      .mockImplementation(() => new Promise(resolve => { releaseCleanup = resolve; }));
    try {
      await submitClear('deleteAccount');
      expect(cleanup).toHaveBeenCalledWith(A);
      expect(releaseCleanup).toEqual(expect.any(Function));
      await auth(B);
      await act(async () => { releaseCleanup(); await new Promise(resolve => setTimeout(resolve, 100)); });
      await act(async () => { mockContext.setPref('profileName', 'Bob active'); });
      expect(readPreferenceScope({}, B).prefs.profileName).toBe('Bob active');
      expect(readPreferenceScope({}, B).prefs.subscriptions.map(item => item.id)).toEqual(['b']);
    } finally { cleanup.mockRestore(); }
  });

  test('localized navigation keeps readable labels and restores the selected tab after a cancelled touch', async () => {
    const arabic = require('./i18n/locales/ar.json');
    await act(async () => {
      mockContext.setPref('language', 'ar');
      await new Promise(resolve => setTimeout(resolve, 100));
    });
    const wallet = Array.from(container.querySelectorAll('.bottom-nav button')).find(button => button.title === arabic.Wallet);
    expect(wallet).toBeTruthy();
    expect(wallet.getAttribute('aria-label')).toBe(arabic.Wallet);
    await act(async () => { wallet.click(); });
    expect(container.querySelector('main').getAttribute('data-view')).toBe('Wallet');
    await act(async () => { wallet.dispatchEvent(new MouseEvent('pointercancel', { bubbles: true })); });
    expect(wallet.classList.contains('nav-active')).toBe(true);
  });

  test('callbacks captured in A cannot change B preferences after the session switch', async () => {
    await auth(A);
    const staleSetter = mockContext.setPref;
    await auth(B);
    await act(async () => { staleSetter('subscriptions', [{ id: 'late-a-ui' }]); });
    expect(readPreferenceScope({}, B).prefs.subscriptions.map(item => item.id)).toEqual(['b']);
    expect(container.textContent).not.toContain('Alice');
  });

  test('a protected device key is revalidated before activation and a late A verification cannot activate it in B', async () => {
    const native = jest.spyOn(platform, 'isNativeApp').mockReturnValue(true);
    const key = jest.spyOn(keyVault, 'nativeAutomationKey').mockReturnValue('a'.repeat(32));
    const originalFetch = global.fetch;
    let releaseA;
    const requests = [];
    global.fetch = jest.fn((url, options) => {
      if (String(url).endsWith('/api/log')) {
        requests.push(options);
        if (options.headers.Authorization.endsWith(A)) return new Promise(resolve => { releaseA = resolve; });
      }
      return Promise.resolve({ ok: false, status: 409, json: async () => ({ error: 'key_already_registered' }) });
    });
    try {
      mockTier = 'pro_plus';
      for (const owner of [A, B]) savePreferenceScope(owner, { ...readPreferenceScope({}, owner).prefs, autoLog: true }, []);
      await auth(A);
      expect(releaseA).toEqual(expect.any(Function));
      await auth(B);
      await act(async () => {
        releaseA({ ok: true, json: async () => ({ registered: true }) });
        await new Promise(resolve => setTimeout(resolve, 50));
      });
      expect(requests.some(options => options.headers.Authorization.endsWith(B))).toBe(true);
      expect(mockContext.prefs.autoLogKey).toBe('');
      expect(readPreferenceScope({}, B).prefs.autoLogKey).toBeUndefined();
    } finally { native.mockRestore(); key.mockRestore(); global.fetch = originalFetch; }
  });

  test('the phone automation key follows the signed-in account and is released at sign-out', async () => {
    const native = jest.spyOn(platform, 'isNativeApp').mockReturnValue(true);
    const select = jest.spyOn(keyVault, 'selectAutomationOwner').mockImplementation(() => {});
    try {
      await auth(A);
      expect(select).toHaveBeenLastCalledWith(A);
      await auth(B);
      expect(select).toHaveBeenLastCalledWith(B);
      await auth(null);
      expect(select).toHaveBeenLastCalledWith(null);
    } finally { native.mockRestore(); select.mockRestore(); }
  });

  test('the workspace is ready for saving again after the same person signs in a second time', async () => {
    await auth(A);
    for (let i = 0; i < 15 && !visibleNav(); i++) await settle();
    await auth(A, sessionToken('123e4567-e89b-42d3-a456-426614174077'));
    for (let i = 0; i < 15 && !mockContext.workspaceReady; i++) await settle();
    expect(mockContext.workspaceReady).toBe(true);
    expect(mockContext.profileCurrent()).toBe(true);
  });

  test('opening Android automation verifies the existing vault key with automatic link logging off', async () => {
    const native = jest.spyOn(platform, 'isNativeApp').mockReturnValue(true);
    const android = jest.spyOn(platform, 'nativePlatform').mockReturnValue('android');
    const deviceKey = 'f'.repeat(32);
    const key = jest.spyOn(keyVault, 'nativeAutomationKey').mockReturnValue(deviceKey);
    const saveKey = jest.spyOn(keyVault, 'saveNativeAutomationKey').mockResolvedValue();
    const originalFetch = global.fetch;
    let finishRegistration;
    const requests = [];
    global.fetch = jest.fn((url, options) => {
      if (!String(url).endsWith('/api/log')) return Promise.resolve({ ok: false, status: 404 });
      const body = JSON.parse(options.body);
      requests.push(body);
      if (requests.length === 1) return new Promise(resolve => { finishRegistration = resolve; });
      return Promise.resolve({ ok: true, json: async () => ({ registered: true }) });
    });
    try {
      mockTier = 'pro_plus';
      await auth(A);
      for (let i = 0; i < 15 && !visibleNav(); i++) await settle();
      expect(visibleNav()).not.toBeNull();
      expect(mockContext.session?.user?.id).toBe(A);
      expect(mockContext.prefs.autoLog).toBe(false);
      await act(async () => { mockContext.openAutoLog(); });
      expect(requests[0]).toMatchObject({ action: 'register', deviceKey });
      expect(mockContext.prefs.autoLogKey).toBe('');
      expect(saveKey).not.toHaveBeenCalled();
      await act(async () => { finishRegistration({ ok: true, json: async () => ({ registered: true }) }); });
      expect(mockContext.prefs.autoLogKey).toBe(deviceKey);
      expect(readPreferenceScope({}, A).prefs.autoLogKey).toBeUndefined();
    } finally {
      native.mockRestore(); android.mockRestore(); key.mockRestore(); saveKey.mockRestore(); global.fetch = originalFetch;
    }
  });

  test('unassigned legacy A financial data is retained for recovery and cannot upload when B signs in', async () => {
    act(() => root.unmount());
    localStorage.clear();
    const legacy = { ...setup, profileName: 'Legacy person', subscriptions: [{ id: 'unassigned-a-private', name: 'Private A' }],
      archive: [{ id: 'unassigned-a-archive' }], membershipCards: [{ id: 'unassigned-a-member' }] };
    const raw = JSON.stringify(legacy);
    localStorage.setItem(LEGACY_PREFERENCES, raw);
    root = createRoot(container);
    await act(async () => { root.render(<App />); });
    const notice = container.querySelector('[role="dialog"][aria-label="Device preferences recovery"]');
    expect(notice?.classList.contains('sheet-center')).toBe(true);
    expect(notice?.textContent).toContain('Older device preferences are saved for recovery');
    expect(container.querySelector('main')?.textContent).not.toContain('Older device preferences are saved for recovery');
    await click(container, 'Close Device preferences recovery');
    expect(container.querySelector('[aria-label="Device preferences recovery"]')).toBeNull();
    expect(localStorage.getItem('movo.preferences.recovery.pending.v1')).toBe('true');
    await auth(B);
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 1700)); });
    const writes = mockSavePreferences.mock.calls.filter(([owner]) => owner === B);
    expect(writes.length).toBeGreaterThan(0);
    expect(JSON.stringify(writes)).not.toContain('unassigned-a-');
    expect(JSON.parse(localStorage.getItem(PREFERENCE_RECOVERY))).toContainEqual({ preferences: raw, stickers: null });
  });

});
