import React from 'react';
import { createRoot } from 'react-dom/client';
import { act } from 'react';
import ScheduledDuePrompt from './ScheduledDuePrompt';

const today = new Date().toLocaleDateString('en-CA');

jest.mock('../lib/scheduledTransactions', () => ({ listScheduledTransactions: async () => [], logScheduledTransaction: () => undefined }));
jest.mock('../lib/billsRepository', () => ({
  listBills: async () => [{ id: 'bill-1', name: 'Rent and Utilities', currency: 'PHP', account_id: 'cash' }],
  listOccurrences: async () => [{ id: 'occ-1', bill_id: 'bill-1', expected_amount: 6000, paid_amount: 0, currency: 'PHP', due_date: new Date().toLocaleDateString('en-CA'), status: 'scheduled' }],
  recordBillPayment: async () => ({}),
}));
jest.mock('../lib/obligationsRepository', () => ({ listLoans: async () => [], listReceivables: async () => [], recordLoanEvent: () => undefined, recordReceivableEvent: () => undefined }));
jest.mock('../lib/paymentAttempts', () => ({ recordPaymentAttempt: async () => null }));
jest.mock('../lib/paymentNotifications', () => ({ syncPaymentNotifications: async () => null, inQuietHours: () => false, canSchedulePaymentNotifications: async () => false }));
jest.mock('../lib/paymentReminderCenter', () => {
  const actual = jest.requireActual('../lib/paymentReminderCenter');
  return { ...actual, getReminderPreferences: async () => ({ enabled: true, reminder_days: [0, 1, 3] }), listReminderEvents: async () => [], recordReminderEvent: async () => null, reminderOccurrenceAllowsDisplay: () => true };
});

const accounts = [
  { id: 'cash', name: 'Cash', account_type: 'cash', currency: 'PHP', balance: 1089.25 },
  { id: 'bank', name: 'Savings', institution_name: 'BPI', account_type: 'bank', currency: 'PHP', balance: 20000 },
];

let root, host;
async function renderPrompt(props = {}) {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => { root.render(<ScheduledDuePrompt session={{ user: { id: 'user-1' } }} accountsView={accounts} {...props} />); });
  for (let i = 0; i < 5 && !document.querySelector('.scheduled-due-prompt'); i += 1) {
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)); });
  }
  return document.querySelector('.scheduled-due-prompt');
}
const setInput = async (input, value) => {
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  await act(async () => { setter.call(input, value); input.dispatchEvent(new Event('input', { bubbles: true })); });
};

afterEach(() => { act(() => root?.unmount()); host?.remove(); document.body.innerHTML = ''; });

describe('due bill reminder sheet', () => {
  it('shows the amount once with a due chip and one primary action', async () => {
    const sheet = await renderPrompt();
    expect(sheet).not.toBeNull();
    expect(sheet.querySelector('.reminder-amount').textContent).toMatch(/PHP 6,000\.00/);
    expect(sheet.querySelector('.reminder-due').textContent).toBe('Due today');
    expect(sheet.querySelector('.reminder-due').className).toContain('is-today');
    expect(sheet.textContent.match(/6,000\.00/g)).toHaveLength(1);
    expect(sheet.querySelectorAll('.primary-button')).toHaveLength(1);
    expect(sheet.querySelectorAll('.secondary-button:not(.reminder-issue-fields *)')).toHaveLength(0);
    expect(sheet.querySelector('#reminder-pay-title').textContent).toBe('Pay from');
  });

  it('tells the app when it opens and closes, so an update never opens over it', async () => {
    const onOpenChange = jest.fn();
    const sheet = await renderPrompt({ onOpenChange });
    expect(onOpenChange.mock.calls).toEqual([[true]]);
    await act(async () => { sheet.querySelector('.sheet-close').click(); await new Promise(resolve => setTimeout(resolve, 300)); });
    expect(document.querySelector('.scheduled-due-prompt')).toBeNull();
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
  });

  it('warns, without blocking, when the account holds less than the split', async () => {
    const sheet = await renderPrompt();
    const hint = sheet.querySelector('.reminder-split .reminder-hint');
    expect(hint.textContent).toBe('More than this account’s balance');
    expect(sheet.querySelector('.primary-button').disabled).toBe(false);
    await setInput(sheet.querySelector('.reminder-split-amount input'), '1000');
    expect(sheet.querySelector('.reminder-split .reminder-hint')).toBeNull();
    expect(sheet.querySelector('.reminder-total').textContent).toContain('PHP 5,000.00 left after this payment');
  });

  it('splits the rest onto another account and offers each account once', async () => {
    const sheet = await renderPrompt();
    await setInput(sheet.querySelector('.reminder-split-amount input'), '1089.25');
    await act(async () => { sheet.querySelector('.reminder-add').click(); });
    const amounts = sheet.querySelectorAll('.reminder-split-amount input');
    expect(amounts).toHaveLength(2);
    expect(amounts[1].value).toBe('4910.75');
    // The rest is counted before the second account is chosen.
    expect(sheet.querySelector('.reminder-total').textContent).toBe('Covers the full bill');
    const secondOptions = [...sheet.querySelectorAll('.reminder-split')[1].querySelectorAll('option')].map(o => o.value);
    expect(secondOptions).not.toContain('cash');
    expect(sheet.querySelector('.reminder-add')).toBeNull();
    expect(sheet.querySelectorAll('.reminder-remove')).toHaveLength(2);
    const remove = sheet.querySelectorAll('.reminder-remove')[1];
    expect(remove.getAttribute('aria-label')).toBe('Remove split');
    await act(async () => { remove.click(); });
    expect(sheet.querySelectorAll('.reminder-split')).toHaveLength(1);
  });

  it('explains a split total above the bill', async () => {
    const sheet = await renderPrompt();
    await setInput(sheet.querySelector('.reminder-split-amount input'), '7000');
    expect(sheet.querySelector('.reminder-hint.is-error').getAttribute('role')).toBe('alert');
    expect(sheet.querySelector('.primary-button').disabled).toBe(true);
  });
});
