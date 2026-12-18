import { inboxLogPayload, reviewInboxMatch } from './inboxLog';

const BPI = { id: 'a1', name: 'BPI', currency: 'PHP' }, GCASH = { id: 'a2', name: 'GCash', currency: 'PHP' }, USD = { id: 'a3', name: 'Wise', currency: 'USD' };
const accounts = [BPI, GCASH, USD];
const item = { id: 'f1', source: 'applepay', transaction_type: 'expense', currency: 'PHP', external_reference: 'ref-9', occurred_at: '2026-12-14T05:59:00.000Z' };
const choice = { account_id: 'a1', amount: 250, merchant: 'Jollibee' };
const opts = { categoryFor: () => 'Food', note: 'Logged from Apple Pay' };

test('an expense keeps the automation source, reference and a guessed category', () => {
  expect(inboxLogPayload(item, { ...choice, transaction_type: 'expense' }, accounts, opts)).toEqual({ type: 'expense', payload: {
    merchant: 'Jollibee', amount: 250, transaction_type: 'expense', account_id: 'a1', occurred_at: item.occurred_at, note: 'Logged from Apple Pay',
    source: 'applepay', external_reference: 'ref-9', currency: 'PHP', category: 'Food' } });
});

test('income is filed under Income', () => {
  const { type, payload } = inboxLogPayload(item, { ...choice, transaction_type: 'income' }, accounts, opts);
  expect(type).toBe('income');
  expect(payload).toMatchObject({ transaction_type: 'income', category: 'Income', account_id: 'a1' });
  expect(payload.transfer_to_account_id).toBeUndefined();
});

test('a transfer moves money to a second account in the same currency', () => {
  const { type, payload } = inboxLogPayload(item, { ...choice, transaction_type: 'transfer', transfer_to_account_id: 'a2' }, accounts, opts);
  expect(type).toBe('transfer');
  expect(payload).toMatchObject({ transaction_type: 'transfer', category: 'Transfer', account_id: 'a1', transfer_to_account_id: 'a2', currency: 'PHP', source: 'applepay' });
});

test('a transfer without a different destination, or across currencies, is refused before saving', () => {
  expect(inboxLogPayload(item, { ...choice, transaction_type: 'transfer' }, accounts, opts).error).toMatch(/Could not log/);
  expect(inboxLogPayload(item, { ...choice, transaction_type: 'transfer', transfer_to_account_id: 'a1' }, accounts, opts).error).toMatch(/Could not log/);
  expect(inboxLogPayload(item, { ...choice, transaction_type: 'transfer', transfer_to_account_id: 'a3' }, accounts, opts).error).toMatch(/same currency/);
  expect(inboxLogPayload({ ...item, currency: 'USD' }, { ...choice, transaction_type: 'transfer', transfer_to_account_id: 'a2' }, accounts, opts).error).toMatch(/same currency/);
});

test('without a choice it keeps the alert\'s own direction, as before', () => {
  expect(inboxLogPayload({ ...item, transaction_type: 'income' }, choice, accounts, opts).type).toBe('income');
  expect(inboxLogPayload({ ...item, transaction_type: undefined }, choice, accounts, opts).type).toBe('expense');
});

test('only an exact inbox reference can silently reuse a transfer', async () => {
  const { payload } = inboxLogPayload(item, { ...choice, transaction_type: 'transfer', transfer_to_account_id: 'a2' }, accounts, opts);
  const existing = { ...payload, id: 'tx1' };
  const ask = jest.fn();
  expect(await reviewInboxMatch(payload, [existing], ask)).toEqual({ existing });
  expect(ask).not.toHaveBeenCalled();
  const ambiguous = { ...payload, external_reference: undefined };
  ask.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
  expect(await reviewInboxMatch(ambiguous, [existing], ask)).toEqual({ cancelled: true });
  expect(await reviewInboxMatch(ambiguous, [existing], ask)).toEqual({ existing: null });
  expect(ask).toHaveBeenCalledTimes(2);
});
