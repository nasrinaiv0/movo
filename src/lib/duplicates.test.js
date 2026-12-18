import { findDuplicate, sameMerchant } from './duplicates';

const records = [
  { id: '1', merchant: 'Jollibee Katipunan', amount: 250, transaction_type: 'expense', account_id: 'a1', occurred_at: '2026-10-30T04:00:00Z' },
  { id: '2', merchant: 'Salary', amount: 50000, transaction_type: 'income', account_id: 'a2', occurred_at: '2026-10-15T01:00:00Z' },
];

test('spots the same purchase logged again from another source', () => {
  expect(findDuplicate({ merchant: 'JOLLIBEE', amount: 250, type: 'expense', date: '2026-10-30T09:30:00Z' }, records)?.id).toBe('1');
  expect(findDuplicate({ merchant: 'Jollibee', amount: '250.00', type: 'expense', date: '2026-10-29T12:00:00Z', account_id: 'a1' }, records)?.id).toBe('1');
});

test('does not flag different purchases', () => {
  expect(findDuplicate({ merchant: 'Jollibee', amount: 251, type: 'expense', date: '2026-10-30T09:30:00Z' }, records)).toBeNull();
  expect(findDuplicate({ merchant: 'Jollibee', amount: 250, type: 'expense', date: '2026-11-02T09:30:00Z' }, records)).toBeNull();
  expect(findDuplicate({ merchant: 'Grab', amount: 250, type: 'expense', date: '2026-10-30T09:30:00Z' }, records)).toBeNull();
  expect(findDuplicate({ merchant: 'Jollibee', amount: 250, type: 'expense', date: '2026-10-30T09:30:00Z', account_id: 'a9' }, records)).toBeNull();
  expect(findDuplicate({ merchant: 'Salary', amount: 50000, type: 'expense', date: '2026-10-15T01:00:00Z' }, records)).toBeNull();
});

test('merchant matching tolerates case, punctuation and extra words', () => {
  expect(sameMerchant('7-Eleven Store #123', '7 eleven')).toBe(true);
  expect(sameMerchant('Netflix', 'Spotify')).toBe(false);
});

test('reference IDs decide: same ref is a duplicate, different refs are two payments', () => {
  const rows = [{ id: 'r1', merchant: 'GCash payment', amount: 500, transaction_type: 'expense', occurred_at: '2026-10-01T04:00:00Z', note: 'Scanned receipt · Ref 7781234567' }];
  expect(findDuplicate({ merchant: 'Other name', amount: 1, type: 'expense', date: '2026-10-30T00:00:00Z', ref: '7781234567' }, rows)?.id).toBe('r1');
  const rows2 = [{ ...rows[0], occurred_at: '2026-10-30T04:00:00Z' }];
  expect(findDuplicate({ merchant: 'GCash payment', amount: 500, type: 'expense', date: '2026-10-30T05:00:00Z', ref: '9990001111' }, rows2)).toBeNull();
});

test.each([
  ['Grab', 'Grabber'], ['Rose Garden Cafe', 'Rose Pharmacy'], ['Blue Coffee', 'Red Coffee'],
  ['Cafe', 'Cafe Lila'], ['Store', 'Store'], ['', 'Market'], ['Market One', 'Market Two'],
])('does not use a substring or one shared word as proof (%s, %s)', (a, b) => {
  expect(sameMerchant(a, b)).toBe(false);
});

test.each([['Café Luna, Inc.', 'Cafe Luna'], ['Jollibee', 'Jollibee Katipunan'], ['7-Eleven Store #123', '7 eleven']])(
  'keeps normalized merchant aliases (%s, %s)', (a, b) => expect(sameMerchant(a, b)).toBe(true));

const transfer = { id: 'posted', merchant: 'Move funds', transaction_type: 'transfer', amount: 100, currency: 'PHP',
  account_id: 'a', transfer_to_account_id: 'b', occurred_at: '2026-11-02T09:30:00Z' };
test.each([{ currency: 'USD' }, { transfer_to_account_id: 'c' }, { account_id: 'c' }, { transaction_type: 'income' }])(
  'does not collapse payments with conflicting ledger fields %j', change => {
    const other = { ...transfer, id: 'other', ...change };
    expect(findDuplicate(other, [transfer])).toBeNull();
    expect(findDuplicate({ ...other, ref: 'AB1234' }, [{ ...transfer, note: 'Ref AB1234' }])).toBeNull();
  });

test('structured references take precedence over fuzzy similarity and notes', () => {
  const row = { ...transfer, external_reference: 'AB_1234', note: 'Ref OTHER' };
  expect(findDuplicate({ ...transfer, id: 'other', ref: 'OTHER' }, [row])).toBeNull();
  expect(findDuplicate({ ...transfer, id: 'other', ref: 'ab_1234', merchant: 'Unknown' }, [row])).toBe(row);
});
