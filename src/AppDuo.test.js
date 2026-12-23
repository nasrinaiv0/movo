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
let mockWidgetReady;
jest.mock('./companion/widgets/launch', () => (c, request, consume, ready) => { mockWidgetReady = ready; });
import App from './App';
import { seedLocalRecords } from './testFixtures';

global.IS_REACT_ACT_ENVIRONMENT = true;
window.scrollTo = jest.fn();

let container, root, errors;
const width = window.innerWidth;
const pose = async (size, bars) => act(async () => {
  window.innerWidth = size;
  if (bars) document.documentElement.dataset.iosBars = bars; else delete document.documentElement.dataset.iosBars;
  window.dispatchEvent(new Event('resize'));
  await new Promise(resolve => setTimeout(resolve, 40));
});
const click = async element => act(async () => { element.click(); await new Promise(resolve => setTimeout(resolve, 0)); });
const tab = name => click(container.querySelector(`nav [data-nav-target="${name}"]`));
const start = async (size, bars) => {
  await act(async () => { root.render(<App />); });
  await pose(size, bars);
};

beforeEach(() => {
  window.localStorage.clear(); seedLocalRecords();
  seedPreferenceFixture(null, JSON.stringify({ onboarded: true, tutorialSeen: true, planWelcomeSeen: true, logsSeenAt: new Date().toISOString() }));
  window.matchMedia = query => ({ matches: Number(/min-width: (\d+)px/.exec(query)?.[1] || Infinity) <= window.innerWidth, addEventListener() {}, removeEventListener() {} });
  errors = jest.spyOn(console, 'error').mockImplementation(() => {});
  container = document.createElement('div'); document.body.appendChild(container); root = createRoot(container);
});
afterEach(async () => {
  const duplicateKeys = errors.mock.calls.filter(call => String(call[0]).includes('same key'));
  errors.mockRestore();
  await act(async () => root.unmount());
  container.remove(); delete document.documentElement.dataset.iosBars; delete document.documentElement.dataset.iosWindow; window.innerWidth = width; delete window.matchMedia; window.localStorage.clear();
  expect(duplicateKeys).toEqual([]);
});

test('an open iPhone Duo keeps the list beside its transaction, and folding turns it into the usual sheet', async () => {
  await start(898, 'right');
  await tab('Transactions');
  expect(container.querySelector('.detail-column.is-empty')).not.toBeNull();
  await click(container.querySelector('.tx-row'));
  const detail = container.querySelector('.detail-column > .tx-detail-sheet');
  expect(container.querySelectorAll('.detail-column')).toHaveLength(1);
  expect(container.querySelector('[aria-modal="true"]')).toBeNull();
  expect(container.querySelector('.tx-row').getAttribute('aria-current')).toBe('true');
  await pose(469, 'right');
  expect(container.querySelector('.sheet-backdrop > .tx-detail-sheet')).toBe(detail);
  expect(detail.getAttribute('aria-modal')).toBe('true');
  await pose(898, 'right');
  expect(container.querySelector('.detail-column > .tx-detail-sheet')).toBe(detail);
});

test('Wallet shows the account beside the list; Menu and Settings keep their list beside the page', async () => {
  await start(674, 'bottom');
  await tab('Wallet');
  await click(container.querySelector('main .account-row, main .wallet-card-item'));
  expect(container.querySelector('.detail-column > .account-hub-sheet')).not.toBeNull();
  await tab('Menu');
  expect(container.querySelector('.detail-column')).toBeNull();
  await click([...container.querySelectorAll('.list-column .menu-tile')].find(tile => tile.textContent.startsWith('Archive')));
  expect(container.querySelectorAll('main')).toHaveLength(1);
  expect(container.querySelector('main .column-empty')).toBeNull();
  expect(container.querySelector('main h1').textContent).toBe('Archive');
  expect(container.querySelector('.list-column [aria-current]').textContent).toContain('Archive');
  await click(container.querySelector('.list-column .header-settings-action'));
  expect(container.querySelector('.list-column h1').textContent).toBe('Settings');
  await pose(469, 'right');
  expect(container.querySelector('.list-column')).toBeNull();
  expect(container.querySelector('main h1').textContent).toBe('Settings');
});

test('choosing another row shows that record in the same column, with one chosen row', async () => {
  await start(898, 'right');
  await tab('Transactions');
  const names = [];
  for (const row of [...container.querySelectorAll('.tx-row')].slice(0, 2)) {
    await click(row);
    expect(container.querySelectorAll('.detail-column')).toHaveLength(1);
    expect([...container.querySelectorAll('.tx-row[aria-current]')]).toEqual([row]);
    names.push(container.querySelector('.detail-column .tx-detail-name').textContent);
    expect(row.textContent).toContain(names[names.length - 1]);
  }
  expect(names[0]).not.toBe(names[1]);
});

test('half-folded, lists keep their columns and other screens keep to one half', async () => {
  await start(898, 'right');
  await tab('Transactions');
  await click(container.querySelector('.tx-row'));
  const detail = container.querySelector('.detail-column > .tx-detail-sheet');
  document.documentElement.dataset.iosWindow = JSON.stringify({ width: 898, height: window.innerHeight, folds: [{ left: 449, right: 449, top: 0, bottom: window.innerHeight, separating: true }] });
  await pose(898, 'right');
  const app = container.querySelector('.movo-app');
  expect(app.classList.contains('has-fold')).toBe(true);
  expect(app.classList.contains('layout-pane')).toBe(false);
  expect(container.querySelector('.detail-column > .tx-detail-sheet')).toBe(detail);
  await click([...detail.querySelectorAll('button')].find(button => button.textContent.trim() === 'Edit'));
  expect(container.querySelector('.sheet-backdrop [aria-modal="true"], .sheet-backdrop[aria-modal="true"]')).not.toBeNull();
  expect(app.classList.contains('has-fold')).toBe(true);
  await click(container.querySelector('.sheet-backdrop [aria-label^="Close"], .sheet-backdrop [aria-label="Cancel"]'));
  await tab('Home');
  expect(app.classList.contains('layout-pane')).toBe(true);
  expect(app.classList.contains('has-columns')).toBe(false);
});

test.each([[430, 'phone'], [820, 'tablet'], [1280, 'desktop']])('other devices at %ipx keep the modal sheet', async size => {
  await start(size);
  await tab('Transactions');
  await click(container.querySelector('.tx-row'));
  expect(container.querySelector('.detail-column, .list-column')).toBeNull();
  expect(container.querySelector('.tx-detail-sheet').getAttribute('aria-modal')).toBe('true');
});

test('a home screen widget opens while a record sits beside its list, but waits for an open sheet', async () => {
  await start(898, 'right');
  await tab('Transactions');
  await click(container.querySelector('.tx-row'));
  expect(container.querySelector('.detail-column > .tx-detail-sheet')).not.toBeNull();
  expect(mockWidgetReady).toBe(true);
  await pose(469, 'right');
  expect(mockWidgetReady).toBe(false);
});

test('MOVO 2.0 tools open over the Menu columns and keep the list in place', async () => {
  await start(898, 'right');
  await tab('Menu');
  const tile = [...container.querySelectorAll('.list-column .menu-tile')].find(item => item.textContent.startsWith('Money lab'));
  await click(tile);
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 400)); });
  expect(container.querySelector('.sheet-backdrop [aria-modal="true"], .sheet-backdrop[aria-modal="true"]')).not.toBeNull();
  expect(container.querySelector('.list-column h1').textContent).toBe('Menu');
  expect(tile.getAttribute('aria-current')).toBeNull();
});

test('a closed iPhone Duo keeps the phone\'s five tabs beside the page, with Quick add in the middle', async () => {
  await start(466, 'right');
  const tabs = () => [...container.querySelectorAll('nav.side-nav button')].map(button => button.dataset.navTarget);
  expect(container.querySelector('.movo-app').classList.contains('side-buttons')).toBe(true);
  expect(tabs()).toHaveLength(5);
  expect(tabs()).toContain('Menu');
  await click(container.querySelector('nav .nav-center'));
  expect(document.querySelector('.quick-add-sheet')).not.toBeNull();
  // Opened, the wider bar has room for Add transaction and Settings again.
  await pose(898, 'right');
  expect(container.querySelector('.movo-app').classList.contains('side-buttons')).toBe(false);
  expect(container.querySelectorAll('nav.side-nav button')).toHaveLength(7);
  expect(container.querySelector('nav .nav-center')).toBeNull();
});

test('an ordinary phone or tablet never gets the closed iPhone Duo layout', async () => {
  for (const size of [390, 820, 1280]) {
    await start(size);
    expect(container.querySelector('.side-buttons')).toBeNull();
  }
});
