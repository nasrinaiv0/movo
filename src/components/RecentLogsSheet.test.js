import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import RecentLogsSheet, { kindOf, isAuto } from './RecentLogsSheet';

global.IS_REACT_ACT_ENVIRONMENT = true;
const now = new Date('2026-11-02T09:00:00Z');
const logs = [
  { id: 't1', merchant: 'Jollibee', amount: 250, currency: 'PHP', type: 'expense', date: now.toISOString(), source: 'applepay', accountName: 'BPI' },
  { id: 't2', merchant: 'Grab', amount: 180, currency: 'PHP', type: 'expense', date: now.toISOString(), source: 'googlepay', accountName: 'GCash' },
  { id: 't3', merchant: 'Salary', amount: 50000, currency: 'PHP', type: 'income', date: now.toISOString(), source: 'manual', accountName: 'BDO' },
];
const failed = [{ id: 'f1', source: 'applepay', reason: 'account_match_required', transaction_type: 'expense', amount: 420, currency: 'PHP', merchant: 'Starbucks', occurred_at: now.toISOString(), created_at: now.toISOString() }];
const accounts = [{ id: '11111111-1111-1111-1111-111111111111', name: 'BPI', institution_name: 'BPI', account_type: 'card', mask: '3187', currency: 'PHP' },
  { id: '22222222-2222-2222-2222-222222222222', name: 'GCash', institution_name: 'GCash', account_type: 'ewallet', currency: 'PHP' }];

function setValue(el, value) {
  act(() => {
    const proto = el.tagName === 'SELECT' ? window.HTMLSelectElement.prototype : window.HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, value);
    el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true }));
  });
}

test('groups sources the way people talk about them', () => {
  expect(['applepay', 'googlepay', 'bank', 'siri_shortcut', 'manual', 'csv_import'].map(kindOf)).toEqual(['applepay', 'googlepay', 'auto', 'auto', 'manual', 'manual']);
});

test('lists new logs by source, opens on what needs attention, and logs a failed payment to a chosen account', async () => {
  const onLog = jest.fn().mockResolvedValue(undefined); const onDismiss = jest.fn().mockResolvedValue(undefined);
  const el = document.createElement('div'); document.body.appendChild(el);
  const root = createRoot(el);
  act(() => root.render(<RecentLogsSheet logs={logs} failed={failed} accounts={accounts} refDate={now} onLog={onLog} onDismiss={onDismiss} onOpen={() => {}} onClose={() => {}} />));
  expect(el.textContent).toContain('While you were away');
  expect(el.textContent).toContain('3 new · 1 not logged');
  const tabs = [...el.querySelectorAll('[role="tab"]')].map(b => b.textContent);
  expect(tabs).toEqual(['All4', 'Auto2', 'Wallet payment1', 'Google Pay1', 'Manual1', 'Not logged1']); // empty groups are hidden
  expect(el.querySelector('[role="tab"][aria-selected="true"]').textContent).toBe('Not logged1');
  expect(el.textContent).toContain('Starbucks');
  expect(el.textContent).toContain('Could not tell which account');

  act(() => [...el.querySelectorAll('button')].find(b => b.textContent === 'Log').click());
  const save = () => [...el.querySelectorAll('button[type="submit"]')][0];
  expect(save().disabled).toBe(true); // an account must be chosen first
  setValue(el.querySelector('select'), accounts[0].id);
  setValue(el.querySelector('input[aria-label="Amount"]'), '425.5');
  expect(save().disabled).toBe(false);
  await act(async () => { save().click(); });
  expect(onLog).toHaveBeenCalledWith(failed[0], { account_id: accounts[0].id, amount: 425.5, merchant: 'Starbucks', transaction_type: 'expense' });

  await act(async () => { [...el.querySelectorAll('button')].find(b => b.textContent === 'Archive').click(); });
  expect(onDismiss).toHaveBeenCalledWith(failed[0]);

  act(() => [...el.querySelectorAll('[role="tab"]')].find(b => b.textContent.startsWith('Wallet payment')).click());
  expect(el.textContent).toContain('Jollibee');
  expect(el.textContent).not.toContain('Grab');
  expect(el.textContent).not.toContain('Starbucks');
  act(() => root.unmount());
});

test('Auto gathers Voice shortcut, Wallet payment and bank notification logs and tags each one; manual entries are untagged', () => {
  expect(['siri_shortcut', 'applepay', 'apple_pay_export', 'bank', 'notification', 'googlepay', 'manual', 'csv_import'].map(isAuto))
    .toEqual([true, true, true, true, true, true, false, false]);
  const mixed = [
    { id: 'a1', merchant: 'Starbucks', amount: 245, currency: 'PHP', type: 'expense', date: now.toISOString(), source: 'applepay', accountName: 'BPI' },
    { id: 'a2', merchant: 'Jollibee', amount: 299, currency: 'PHP', type: 'expense', date: now.toISOString(), source: 'siri_shortcut', accountName: 'Cash' },
    { id: 'a3', merchant: 'Puregold', amount: 1864, currency: 'PHP', type: 'expense', date: now.toISOString(), source: 'notification', accountName: 'BPI' },
    { id: 'a4', merchant: 'Salary', amount: 50000, currency: 'PHP', type: 'income', date: now.toISOString(), source: 'manual', accountName: 'BDO' },
  ];
  const el = document.createElement('div'); document.body.appendChild(el);
  const root = createRoot(el);
  act(() => root.render(<RecentLogsSheet logs={mixed} refDate={now} onOpen={() => {}} onClose={() => {}} />));
  const tabs = [...el.querySelectorAll('[role="tab"]')].map(b => b.textContent);
  expect(tabs).toEqual(['All4', 'Auto3', 'Wallet payment1', 'Manual1']);
  const tagged = () => [...el.querySelectorAll('.tx-row')].filter(r => r.querySelector('.tx-auto-tag')).map(r => r.querySelector('strong').textContent);
  expect(tagged()).toEqual(['Starbucks', 'Jollibee', 'Puregold']);
  expect(el.querySelector('.tx-auto-tag').textContent).toBe('Auto');
  act(() => [...el.querySelectorAll('[role="tab"]')].find(b => b.textContent.startsWith('Auto')).click());
  const rows = [...el.querySelectorAll('.tx-row strong')].map(s => s.textContent);
  expect(rows).toEqual(['Starbucks', 'Jollibee', 'Puregold']);
  expect(el.textContent).toContain('Voice shortcut');
  expect(el.textContent).toContain('Notification');
  act(() => root.unmount());
});

test('a failed payment can be logged as income or as a transfer to another account', async () => {
  const onLog = jest.fn().mockResolvedValue(undefined);
  const el = document.createElement('div'); document.body.appendChild(el);
  const root = createRoot(el);
  act(() => root.render(<RecentLogsSheet failed={failed} accounts={accounts} refDate={now} onLog={onLog} onDismiss={() => {}} onOpen={() => {}} onClose={() => {}} />));
  act(() => [...el.querySelectorAll('button')].find(b => b.textContent === 'Log').click());
  const typeButtons = () => [...el.querySelectorAll('.rl-fix-type button')];
  expect(typeButtons().map(b => b.textContent)).toEqual(['Expense', 'Income', 'Transfer']);
  expect(typeButtons()[0].getAttribute('aria-pressed')).toBe('true'); // the alert's own direction is chosen first
  const save = () => el.querySelector('button[type="submit"]');
  setValue(el.querySelector('select'), accounts[0].id);

  act(() => typeButtons()[1].click());
  await act(async () => { save().click(); });
  expect(onLog).toHaveBeenLastCalledWith(failed[0], { account_id: accounts[0].id, amount: 420, merchant: 'Starbucks', transaction_type: 'income' });

  act(() => typeButtons()[2].click());
  expect(el.textContent).toContain('From account');
  expect(el.textContent).toContain('To account');
  expect(save().disabled).toBe(true); // a transfer needs a destination
  const destination = el.querySelectorAll('select')[1];
  expect([...destination.options].map(o => o.value)).not.toContain(accounts[0].id); // never the same account
  setValue(destination, accounts[1].id);
  expect(save().disabled).toBe(false);
  await act(async () => { save().click(); });
  expect(onLog).toHaveBeenLastCalledWith(failed[0], { account_id: accounts[0].id, amount: 420, merchant: 'Starbucks', transaction_type: 'transfer', transfer_to_account_id: accounts[1].id });
  act(() => root.unmount());
});
