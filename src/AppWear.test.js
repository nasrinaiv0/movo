import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { seedPreferenceFixture } from './testPreferenceFixtures';
jest.mock('./lib/usePlanEntitlement', () => {
  const entitlement = { tier:'pro_plus', active:true, expiresAt:'2099-01-01T00:00:00Z' };
  const refreshEntitlement = jest.fn();
  return { usePlanEntitlement: () => ({ entitlement, refreshEntitlement }) };
});
jest.mock('./lib/supabaseClient', () => ({ supabase: null, supabaseConfigured: false }));
jest.mock('./lib/financeRepository', () => ({
  getCurrentSession: jest.fn().mockResolvedValue(null),
  listAccounts: jest.fn().mockResolvedValue([]),
  listTransactions: jest.fn().mockResolvedValue([]),
  createAccount: jest.fn(),
  updateAccount: jest.fn(),
  createTransaction: jest.fn(),
  updateTransaction: jest.fn(),
  deleteTransaction: jest.fn(),
  signOut: jest.fn(),
  loadPreferences: jest.fn().mockResolvedValue(null),
  savePreferences: jest.fn().mockResolvedValue(null),
  savePreferencesIfUnchanged: jest.fn().mockResolvedValue({ updated_at: 'saved' }),
}));
let mockAsk, mockTap;
// Planning needs a cloud account for its sections. Like the real page, this one reads the asked tab when it opens.
jest.mock('./screens/FinancialPlanning', () => {
  const { useState } = jest.requireActual('react');
  return { __esModule: true, default: ({ c }) => {
    const [tab, setTab] = useState(c.planTab);
    return <main><output data-tab={tab} /><button type="button" onClick={() => setTab('overview')}>Overview</button></main>;
  } };
});
jest.mock('./lib/native', () => ({ ...jest.requireActual('./lib/native'), listenForWearActions: onWear => { mockAsk = onWear; return () => {}; },
  listenForAppUrls: ({ onWidget }) => { mockTap = onWidget; return () => {}; } }));
import App from './App';
import { seedLocalRecords } from './testFixtures';

global.IS_REACT_ACT_ENVIRONMENT = true;
window.scrollTo = jest.fn();

let container, root;
const settle = () => act(async () => { await new Promise(resolve => setTimeout(resolve, 60)); });
const ask = async action => { await act(async () => { mockAsk(action); }); await settle(); };
const start = async () => { await act(async () => { root.render(<App />); }); await settle(); };
const typeShown = () => container.querySelector('[aria-modal="true"] [data-guide-type][aria-pressed="true"]')?.textContent;
// Sealed with a fresh nonce on every write, so an unchanged copy means nothing was written.
const records = () => Object.entries(window.localStorage).filter(([key]) => key.startsWith('movo.finance.sealed.')).sort();

beforeEach(() => {
  window.localStorage.clear(); seedLocalRecords();
  seedPreferenceFixture(null, JSON.stringify({ onboarded: true, tutorialSeen: true, planWelcomeSeen: true, logsSeenAt: new Date().toISOString() }));
  container = document.createElement('div'); document.body.appendChild(container); root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove(); delete window.__MOVO_SETUP_GATE__; window.localStorage.clear();
});

test('a watch opens a blank entry of the asked type and saves nothing', async () => {
  await start();
  const before = records();
  for (const [action, type] of [['quickLog', 'Expense'], ['income', 'Income']]) {
    await ask(action);
    expect(container.querySelectorAll('[aria-modal="true"]')).toHaveLength(1);
    expect(typeShown()).toContain(type);
    await act(async () => { container.querySelector('[aria-modal="true"] .tx-close-compact').click(); });
    await settle();
  }
  expect(before).toHaveLength(2);
  expect(records()).toEqual(before);
});

test('a category tile on the Home Screen opens a blank expense, and its category stays whatever is typed', async () => {
  await start();
  const before = records();
  const chosen = () => container.querySelector('.tx-cats [aria-pressed="true"]')?.textContent;
  const type = async merchant => { await act(async () => {
    const note = container.querySelector('.tx-note input');
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(note, merchant);
    note.dispatchEvent(new Event('input', { bubbles: true }));
  }); };
  await act(async () => { mockTap({ key: 'log', category: 'transport', at: Date.now() }); });
  await settle();
  expect(typeShown()).toContain('Expense');
  expect(chosen()).toBe('Transportation');
  expect(container.querySelector('.tx-value').textContent).toBe('0');
  await type('Jollibee');
  expect(chosen()).toBe('Transportation');
  await act(async () => { container.querySelector('[aria-modal="true"] .tx-close-compact').click(); });
  await settle();
  // Any other way in still guesses from the words.
  await ask('quickLog');
  await type('Grab ride');
  expect(chosen()).toBe('Transportation');
  await type('Jollibee');
  expect(chosen()).toBe('Food & Dining');
  expect(records()).toEqual(before);
});

test('a watch opens Bills, also from another part of planning, and the chat', async () => {
  await start();
  const selected = () => container.querySelector('output[data-tab]')?.dataset.tab;
  await ask('bills');
  expect(selected()).toBe('bills');
  await act(async () => { [...container.querySelectorAll('main button')].find(button => button.textContent.startsWith('Overview')).click(); });
  expect(selected()).toBe('overview');
  await ask('bills');
  expect(selected()).toBe('bills');
  await ask('ask');
  expect(container.querySelector('#movo-ai-prompt')).not.toBeNull();
});

test('a page request never replaces a form that is open on the page', async () => {
  await start();
  await ask('bills');
  const form = document.createElement('div');
  form.setAttribute('aria-modal', 'true');
  container.querySelector('main').appendChild(form);
  await ask('ask');
  expect(container.querySelector('#movo-ai-prompt')).toBeNull();
  expect(container.querySelector('output[data-tab="bills"]')).not.toBeNull();
  form.remove();
  await act(async () => { container.querySelector('nav [data-nav-target="Wallet"]').click(); });
  await settle();
  expect(container.querySelector('#movo-ai-prompt')).toBeNull();
});

test('a watch cannot get past setup', async () => {
  window.__MOVO_SETUP_GATE__ = true;
  seedPreferenceFixture(null, JSON.stringify({ onboarded: false }));
  await start();
  await ask('income');
  expect(container.querySelector('[data-guide-type]')).toBeNull();
  await ask('ask');
  expect(container.querySelector('#movo-ai-prompt')).toBeNull();
});
