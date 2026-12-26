import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import FinancialPlanning from './FinancialPlanning';
import BillsPanel from '../components/BillsPanel';
import * as obligations from '../lib/obligationsRepository';
import * as billsRepo from '../lib/billsRepository';

jest.mock('../lib/obligationsRepository');
jest.mock('../lib/billsRepository');
global.IS_REACT_ACT_ENVIRONMENT = true;

// The compact layout (owner, 2026-12-23): the tabs lead, closed records fold away and every field says what it expects.
const accounts = [{ id: 'bank', name: 'BPI Savings', account_type: 'bank', currency: 'PHP', balance: 80000 }];
const loan = { id: 'l1', name: 'Car loan', lender: 'BPI', obligation_type: 'loan', principal_amount: 100000, outstanding_principal: 60000, currency: 'PHP', status: 'active', due_date: '2026-12-01', account_id: 'bank' };
const paidLoan = { ...loan, id: 'l2', name: 'Old phone', outstanding_principal: 0, status: 'paid' };

let el, root;
beforeEach(() => {
  obligations.listLoans.mockResolvedValue([loan, paidLoan]);
  obligations.listReceivables.mockResolvedValue([]);
  obligations.listGoals.mockResolvedValue([]);
  obligations.listGoalAllocations.mockResolvedValue([]);
  obligations.listPlanAllocations.mockResolvedValue([]);
  billsRepo.listBills.mockResolvedValue([]);
  billsRepo.listOccurrences.mockResolvedValue([]);
  billsRepo.listBillPayments.mockResolvedValue([]);
  el = document.createElement('div'); document.body.appendChild(el); root = createRoot(el);
});
afterEach(() => { act(() => root.unmount()); el.remove(); });

const open = () => act(async () => root.render(<FinancialPlanning c={{
  cloudMode: true, base: 'PHP', show: true, accountsView: accounts, toBase: value => value,
  go: jest.fn(), refreshFinance: jest.fn(), session: { user: { id: 'u' } },
}} />));
const press = (scope, text) => act(async () => [...scope.querySelectorAll('button')].find(b => b.textContent.includes(text)).click());

test('the tabs come first on every section and the net worth card stays on Overview', async () => {
  await open();
  const sections = el.querySelector('.fp-sections');
  expect(sections.compareDocumentPosition(el.querySelector('.fp-hero')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  for (const name of ['Credit cards', 'Bills', 'Loans & debts', 'Owed to you', 'Goals & Plans']) {
    await press(sections, name);
    expect(el.querySelector('.fp-hero')).toBeNull();
    expect(el.querySelector('.fp-sections [aria-pressed="true"]').textContent).toContain(name);
  }
  await press(el.querySelector('.fp-sections'), 'Overview');
  expect(el.querySelector('.fp-hero')).not.toBeNull();
});

test('paid records are folded with their count and offer no payment', async () => {
  await open();
  await press(el.querySelector('.fp-sections'), 'Loans & debts');
  const closed = el.querySelector('.fp-closed');
  expect(closed.open).toBe(false);
  expect(closed.querySelector('summary').textContent).toBe('Closed1');
  expect(closed.textContent).toContain('Old phone');
  expect([...closed.querySelectorAll('button.primary-button')]).toHaveLength(0);
  const active = [...el.querySelectorAll('.fp-loan-card')].filter(card => !closed.contains(card));
  expect(active).toHaveLength(1);
  expect(active[0].querySelectorAll('button.primary-button')).toHaveLength(1);
});

test('the closed group opens by itself when nothing is active', async () => {
  obligations.listLoans.mockResolvedValue([paidLoan]);
  await open();
  await press(el.querySelector('.fp-sections'), 'Loans & debts');
  expect(el.querySelector('.fp-closed').open).toBe(true);
});

test('Add a loan folds the rare choices, keeps them in the form and opens them when one is missing', async () => {
  await open();
  await act(async () => el.querySelector('button[aria-label="Add"]').click());
  await press(document.querySelector('[role="dialog"]'), 'Add a loan or debt');
  const dialog = document.querySelector('[role="dialog"]');
  const more = dialog.querySelector('details.fp-more-fields');
  const receiving = dialog.querySelector('#loan-receiving-account');
  expect(more.open).toBe(false);
  expect(more.contains(receiving)).toBe(true);
  act(() => { receiving.dispatchEvent(new Event('invalid', { cancelable: true })); });
  expect(more.open).toBe(true);
});

test('every typed field in the planning sheets shows an example or its default', async () => {
  await open();
  for (const sheet of ['Add a loan or debt', 'Record money owed to you', 'Create a savings goal']) {
    await act(async () => el.querySelector('button[aria-label="Add"]').click());
    await press(document.querySelector('[role="dialog"]'), sheet);
    const dialog = document.querySelector('[role="dialog"]');
    expect(dialog.textContent).toContain(sheet);
    const bare = [...dialog.querySelectorAll('input, textarea')]
      .filter(field => !['checkbox', 'date', 'file', 'hidden'].includes(field.type) && !field.placeholder);
    expect(bare.map(field => field.closest('label')?.textContent)).toEqual([]);
    await act(async () => dialog.querySelector('.sheet-close').click());
  }
});

test('Bills hides every amount while balances are hidden', async () => {
  const today = new Date().toLocaleDateString('en-CA');
  billsRepo.listBills.mockResolvedValue([{ id: 'b1', name: 'Rent', category: 'Housing', amount: 15858, amount_type: 'fixed', currency: 'PHP', frequency: 'monthly', status: 'active' }]);
  billsRepo.listOccurrences.mockResolvedValue([{ id: 'o1', bill_id: 'b1', due_date: today, expected_amount: 15858, paid_amount: 0, currency: 'PHP', status: 'scheduled' }]);
  await act(async () => root.render(<BillsPanel c={{ base: 'PHP', show: false }} accounts={accounts} />));
  expect(el.textContent).toContain('Rent');
  expect(el.textContent).not.toContain('15,858');
  await act(async () => root.render(<BillsPanel c={{ base: 'PHP', show: true }} accounts={accounts} />));
  expect(el.textContent).toContain('15,858');
});
