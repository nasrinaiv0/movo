import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import AccountDetailsSheet from './AccountDetailsSheet';

global.IS_REACT_ACT_ENVIRONMENT = true;

jest.mock('./Icon', () => ({ __esModule: true, default: () => null }));
jest.mock('./ui', () => {
  const React = require('react');
  return {
    Sheet: ({ children }) => React.createElement('div', { 'data-testid': 'sheet' }, children),
    TransactionRow: () => null,
    Money: () => null,

  };
});
jest.mock('./MoneyFlow', () => {
  const React = require('react');
  return { __esModule: true, default: ({ txs, variant }) => React.createElement('div', { 'data-testid': 'account-money-flow', 'data-transaction-ids': txs.map(item => item.id).join(','), 'data-variant': variant }) };
});
jest.mock('./CardArt', () => {
  const React = require('react');
  return { __esModule: true, default: ({ a, qrCode, onQrClick }) => React.createElement('div', { 'data-testid': 'card-art', 'data-qr': qrCode, 'data-account-type': a?.account_type, 'data-account-name': a?.institution_name || a?.name }, qrCode && React.createElement('button', { type: 'button', 'aria-label': 'Enlarge QR code', onClick: onQrClick }, 'QR')) };
});
jest.mock('./AccountTile', () => {
  const React = require('react');
  return {
    __esModule: true,
    default: ({ qrCode, onQrClick }) => React.createElement('div', { 'data-testid': 'account-tile', 'data-qr': qrCode }, qrCode && React.createElement('button', { type: 'button', 'aria-label': 'Enlarge QR code', onClick: onQrClick }, 'QR')),
    styleFor: () => ({}),
  };
});
jest.mock('../lib/cashback', () => ({ estimateCashback: () => [] }));
let mockScheduled = () => Promise.resolve([]);
jest.mock('../lib/scheduledTransactions', () => ({ listScheduledTransactions: () => mockScheduled() }));
jest.mock('../lib/obligationsRepository', () => ({ listGoals: jest.fn(() => Promise.resolve([])), listGoalAllocations: jest.fn(() => Promise.resolve([])) }));

test('read-only account hub shows resolved QR artwork, supports Escape to close zoom, and hides edit/archive actions', async () => {
  const el = document.createElement('div');
  document.body.appendChild(el);
  const root = createRoot(el);
  const qr = 'https://storage.example/signed-account-qr';
  const onEdit = jest.fn();
  const onArchive = jest.fn();
  const onAddTransaction = jest.fn();

  await act(async () => {
    root.render(<AccountDetailsSheet
      account={{ id: 'bank-1', name: 'BPI Savings', account_type: 'bank', currency: 'PHP', balance: 1200 }}
      accounts={[]}
      transactions={[]}
      prefs={{}}
      subscriptions={[]}
      show
      qrCodeDisplay={qr}
      canEdit={false}
      onClose={jest.fn()}
      onEdit={onEdit}
      onArchive={onArchive}
      onAddTransaction={onAddTransaction}
      onOpenTransaction={jest.fn()}
      onOpenAccount={jest.fn()}
    />);
    await Promise.resolve();
  });

  expect(el.querySelector('[data-testid="card-art"]')?.getAttribute('data-qr')).toBe(qr);
  expect(el.querySelector('[data-testid="card-art"]')?.getAttribute('data-account-type')).toBe('bank');
  expect(el.querySelector('[data-testid="card-art"]')?.getAttribute('data-account-name')).toBe('BPI Savings');
  expect(el.querySelector('[data-testid="account-tile"]')).toBeNull();
  expect(el.textContent).toContain('Add transaction');
  expect(el.textContent).not.toContain('Edit account');
  expect(el.textContent).not.toContain('Archive account');

  await act(async () => el.querySelector('button[aria-label="Enlarge QR code"]').click());
  expect(el.querySelector('[role="dialog"][aria-modal="true"]')).not.toBeNull();

  await act(async () => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })));
  expect(el.querySelector('[role="dialog"][aria-modal="true"]')).toBeNull();
  expect(onEdit).not.toHaveBeenCalled();
  expect(onArchive).not.toHaveBeenCalled();

  act(() => root.unmount());
  el.remove();
});


test('account overview shows Money Flow scoped to the selected account', async () => {
  const el = document.createElement('div');
  document.body.appendChild(el);
  const root = createRoot(el);
  // One shared timestamp: separate new Date() calls could land a millisecond apart and reorder the list.
  const now = new Date().toISOString();
  const transactions = [
    { id: 'cash-expense', account_id: 'cash-1', type: 'expense', amount: 125, date: now },
    { id: 'cash-income', account_id: 'cash-1', type: 'income', amount: 500, date: now },
    { id: 'transfer-to-cash', account_id: 'other-account', transfer_to_account_id: 'cash-1', type: 'transfer', amount: 300, date: now },
    { id: 'other-account-expense', account_id: 'other-account', type: 'expense', amount: 800, date: now },
  ];
  await act(async () => {
    root.render(<AccountDetailsSheet
      account={{ id: 'cash-1', name: 'Cash', account_type: 'cash', currency: 'PHP', balance: 1000 }}
      accounts={[]}
      transactions={transactions}
      prefs={{}}
      subscriptions={[]}
      show
      onClose={jest.fn()}
    />);
    await Promise.resolve();
  });
  expect(el.querySelector('[aria-label="Last 10 Days Spending"]')).toBeNull();
  const flow = el.querySelector('[data-testid="account-money-flow"]');
  expect(flow).not.toBeNull();
  expect(flow.getAttribute('data-variant')).toBe('bars');
  expect(flow.getAttribute('data-transaction-ids').split(',')).toEqual(['cash-expense', 'cash-income', 'transfer-to-cash']);
  act(() => root.unmount());
  el.remove();
});


test('connected items show goal and plan allocations belonging to the selected account', async () => {
  const el = document.createElement('div');
  document.body.appendChild(el);
  const root = createRoot(el);
  await act(async () => {
    root.render(<AccountDetailsSheet
      account={{ id: 'bank-1', name: 'BPI Savings', account_type: 'bank', currency: 'PHP', balance: 12000 }}
      accounts={[]}
      transactions={[]}
      prefs={{}}
      subscriptions={[]}
      plans={[{ id: 'trip', name: 'Japan trip', currency: 'PHP', fundingAllocations: [
        { id: 'plan-allocation', account_id: 'bank-1', amount: 2500, currency: 'PHP', status: 'allocated', created_at: '2026-11-01T00:00:00Z' },
        { id: 'other-account-plan', account_id: 'cash-1', amount: 900, currency: 'PHP', status: 'allocated' },
      ] }]}
      show
      onClose={jest.fn()}
    />);
    await Promise.resolve();
  });
  const tabs = [...el.querySelectorAll('[role="tab"]')];
  await act(async () => tabs.find(tab => tab.textContent.includes('Connected'))?.click());
  expect(el.textContent).toContain('Allocated funds for goals and plans');
  expect(el.textContent).toContain('Japan trip');
  expect(el.textContent).toContain('₱2,500.00');
  expect(el.textContent).not.toContain('other-account-plan');
  expect(el.textContent).not.toContain('₱900.00');
  act(() => root.unmount());
  el.remove();
});


test('connected items load cloud goal allocations and include linked bank allocations for a debit card', async () => {
  const repository = require('../lib/obligationsRepository');
  repository.listGoals.mockResolvedValue([{ id: 'goal-1', name: 'Emergency fund' }]);
  repository.listGoalAllocations.mockResolvedValue([
    { id: 'goal-allocation', goal_id: 'goal-1', account_id: 'bank-1', amount: 1800, currency: 'PHP', status: 'allocated', created_at: '2026-11-02T00:00:00Z' },
    { id: 'unrelated-allocation', goal_id: 'goal-1', account_id: 'cash-1', amount: 700, currency: 'PHP', status: 'allocated' },
  ]);
  const el = document.createElement('div');
  document.body.appendChild(el);
  const root = createRoot(el);
  await act(async () => {
    root.render(<AccountDetailsSheet
      account={{ id: 'debit-1', name: 'BPI Debit', account_type: 'card', cardKind: 'debit', linkedAccountId: 'bank-1', currency: 'PHP', balance: 0 }}
      accounts={[{ id: 'bank-1', name: 'BPI Savings', account_type: 'bank', currency: 'PHP', balance: 5000 }]}
      transactions={[]}
      prefs={{}}
      subscriptions={[]}
      cloudMode
      show
      onClose={jest.fn()}
    />);
    await Promise.resolve();
    await Promise.resolve();
  });
  const tabs = [...el.querySelectorAll('[role="tab"]')];
  await act(async () => tabs.find(tab => tab.textContent.includes('Connected'))?.click());
  expect(el.textContent).toContain('Emergency fund');
  expect(el.textContent).toContain('₱1,800.00');
  expect(el.textContent).not.toContain('₱700.00');
  expect(repository.listGoals).toHaveBeenCalled();
  act(() => root.unmount());
  el.remove();
});

test('an e-wallet account shows its payment QR and opens the enlarge preview', async () => {
  const el = document.createElement('div');
  document.body.appendChild(el);
  const root = createRoot(el);
  await act(async () => {
    root.render(<AccountDetailsSheet
      account={{ id: 'wallet-qr-1', name: 'GCash', account_type: 'e_wallet', currency: 'PHP', balance: 250 }}
      accounts={[]} transactions={[]} prefs={{}} subscriptions={[]} show
      qrCodeDisplay="https://storage.example/ewallet-signed-qr"
      canEdit onClose={jest.fn()} onEdit={jest.fn()} onArchive={jest.fn()}
      onAddTransaction={jest.fn()} onOpenTransaction={jest.fn()} onOpenAccount={jest.fn()} />);
    await Promise.resolve();
  });
  expect(el.querySelector('[data-testid="card-art"]')?.getAttribute('data-qr')).toBe('https://storage.example/ewallet-signed-qr');
  expect(el.querySelector('[data-testid="card-art"]')?.getAttribute('data-account-type')).toBe('e_wallet');
  await act(async () => el.querySelector('button[aria-label="Enlarge QR code"]').click());
  expect(el.querySelector('[role="dialog"][aria-modal="true"]')).not.toBeNull();
  act(() => root.unmount()); el.remove();
});

test('beside a list, the next account never shows the last one\'s tab or scheduled payments', async () => {
  const el = document.createElement('div');
  document.body.appendChild(el);
  const root = createRoot(el);
  const show = id => <AccountDetailsSheet column account={{ id, name: id, account_type: 'bank', currency: 'PHP', balance: 10 }} onClose={() => {}} />;
  mockScheduled = () => Promise.resolve([{ id: 's1', account_id: 'first', title: 'Rent of first', amount: 5, status: 'active', scheduled_for: '2030-01-01' }]);
  await act(async () => { root.render(show('first')); });
  const tabs = () => [...el.querySelectorAll('.account-hub-tabs button')];
  await act(async () => { tabs()[2].click(); });
  const chosen = () => tabs().findIndex(button => button.getAttribute('aria-selected') === 'true' || button.classList.contains('active') || button.classList.contains('on'));
  expect(chosen()).toBe(2);
  expect(el.textContent).toContain('Rent of first');
  mockScheduled = () => new Promise(() => {});
  await act(async () => { root.render(show('second')); });
  expect(chosen()).toBe(0);
  for (const button of tabs()) { await act(async () => { button.click(); }); expect(el.textContent).not.toContain('Rent of first'); }
  await act(async () => root.unmount());
  el.remove();
  mockScheduled = () => Promise.resolve([]);
});
