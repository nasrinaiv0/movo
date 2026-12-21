import { buildTransactionRunningBalances } from './transactionRunningBalances';

const a = (id, balance = 0, extra = {}) => ({ id, name: id, account_type: 'bank', currency: 'PHP', opening_balance: balance, ...extra });
const tx = (id, type, amount, date, account_id, transfer_to_account_id) =>
  ({ id, type, origAmount: amount, origCurrency: 'PHP', date, account_id, transfer_to_account_id });

test('shows cents-accurate post-transaction balances independently of display sort and updates history after edits', () => {
  const accounts = [a('bank', 1000)];
  const rows = [tx('last', 'expense', 14.45, '2026-11-08T12:00:00Z', 'bank'),
    tx('first', 'expense', 0.1, '2026-11-07T12:00:00Z', 'bank'),
    tx('income', 'income', 5.05, '2026-11-08T09:00:00Z', 'bank')];
  const result = buildTransactionRunningBalances({ transactions: rows, accounts });
  expect(result.get('first')[0].value).toBe(999.9);
  expect(result.get('income')[0].value).toBe(1004.95);
  expect(result.get('last')[0].value).toBe(990.5);
  expect(buildTransactionRunningBalances({ transactions: rows.filter(t => t.id !== 'first'), accounts }).get('last')[0].value).toBe(990.6);
});

test('transfers give each account its own after balance; shared debit cards route to bank', () => {
  const accounts = [a('bank', 50), a('destination', 20), a('debit', 0, { account_type: 'card', cardKind: 'debit' })];
  const result = buildTransactionRunningBalances({ accounts,
    cardBankLinks: { debit: 'bank' },
    transactions: [
      tx('purchase', 'expense', 2.5, '2026-11-07T10:00:00Z', 'debit'),
      tx('transfer', 'transfer', 10, '2026-11-08T10:00:00Z', 'bank', 'destination'),
    ] });
  expect(result.get('purchase')).toEqual([expect.objectContaining({ accountName: 'bank', value: 47.5 })]);
  expect(result.get('transfer')).toEqual([
    expect.objectContaining({ accountName: 'bank', value: 37.5 }),
    expect.objectContaining({ accountName: 'destination', value: 30 }),
  ]);
});

test('credit cards show remaining credit, without mixing bank cash; unposted card payments count once', () => {
  const accounts = [a('credit', 0, { account_type: 'card', cardKind: 'credit' }), a('bank', 200)];
  const result = buildTransactionRunningBalances({ accounts, accountStyles: { credit: { cardKind: 'credit', creditLimit: 500 } },
    creditCardPayments: { credit: [{ id: 'p1', month: '2026-11', date: '2026-11-07', amount: 10 }] },
    transactions: [tx('purchase', 'expense', 80, '2026-11-06T10:00:00Z', 'credit'), tx('later', 'expense', 20, '2026-11-08T10:00:00Z', 'credit')] });
  expect(result.get('purchase')[0]).toEqual(expect.objectContaining({ label: 'Credit left', value: 420 }));
  expect(result.get('later')[0]).toEqual(expect.objectContaining({ value: 410 }));
});

test('excludes reversed and pending entries and never invents unavailable account balances', () => {
  const accounts = [a('bank', 100)];
  const result = buildTransactionRunningBalances({ accounts, transactions: [
    { ...tx('void', 'expense', 50, '2026-11-05', 'bank'), status: 'reversed' },
    { ...tx('pending', 'expense', 50, '2026-11-06', 'bank'), status: 'pending' },
    tx('posted', 'expense', 20, '2026-11-07', 'bank'),
    tx('unknown', 'expense', 20, '2026-11-08', 'not-my-account'),
  ] });
  expect(result.has('void')).toBe(false);
  expect(result.has('pending')).toBe(false);
  expect(result.get('posted')[0].value).toBe(80);
  expect(result.get('unknown')).toEqual([]);
});

test('currency conversion failure hides the balance, never guesses conversion', () => {
  const result = buildTransactionRunningBalances({
    accounts: [a('bank', 100)],
    transactions: [tx('fx', 'expense', 5, '2026-11-07', 'bank'), tx('later', 'expense', 5, '2026-11-08', 'bank')],
    convertAmount: () => NaN,
  });
  expect(result.get('fx')).toEqual([]);
  expect(result.get('later')).toEqual([]);
});

describe('balance before each transaction (transaction details)', () => {
  test('each entry carries the balance just before it, which equals the previous after value', () => {
    const accounts = [a('bank', 1000)];
    const result = buildTransactionRunningBalances({ accounts, transactions: [
      tx('one', 'expense', 100.1, '2026-11-07T10:00:00Z', 'bank'),
      tx('two', 'income', 50.05, '2026-11-08T10:00:00Z', 'bank'),
    ] });
    expect(result.get('one')[0]).toEqual(expect.objectContaining({ accountId: 'bank', kind: 'balance', beforeLabel: 'Balance before', before: 1000, value: 899.9 }));
    expect(result.get('two')[0]).toEqual(expect.objectContaining({ before: 899.9, value: 949.95 }));
  });

  test('a transfer shows the pair for both accounts; a linked debit card shows its bank', () => {
    const accounts = [a('bank', 50), a('destination', 20), a('debit', 0, { account_type: 'card', cardKind: 'debit' })];
    const result = buildTransactionRunningBalances({ accounts, cardBankLinks: { debit: 'bank' }, transactions: [
      tx('purchase', 'expense', 2.5, '2026-11-07T10:00:00Z', 'debit'),
      tx('transfer', 'transfer', 10, '2026-11-08T10:00:00Z', 'bank', 'destination'),
    ] });
    expect(result.get('purchase')).toEqual([expect.objectContaining({ accountId: 'bank', before: 50, value: 47.5 })]);
    expect(result.get('transfer')).toEqual([
      expect.objectContaining({ accountId: 'bank', before: 47.5, value: 37.5 }),
      expect.objectContaining({ accountId: 'destination', before: 20, value: 30 }),
    ]);
  });

  test('a credit card shows the credit left before and after', () => {
    const accounts = [a('credit', 0, { account_type: 'card', cardKind: 'credit' })];
    const result = buildTransactionRunningBalances({ accounts, accountStyles: { credit: { cardKind: 'credit', creditLimit: 500 } },
      transactions: [tx('purchase', 'expense', 80, '2026-11-06T10:00:00Z', 'credit')] });
    expect(result.get('purchase')[0]).toEqual(expect.objectContaining({ kind: 'credit', label: 'Credit left', beforeLabel: 'Credit left before', before: 500, value: 420 }));
  });

  test('same-time entries keep a stable order by logged time, so before always chains from the previous after', () => {
    const accounts = [a('bank', 100)];
    const at = '2026-11-07T10:00:00Z';
    const result = buildTransactionRunningBalances({ accounts, transactions: [
      { ...tx('b', 'expense', 5, at, 'bank'), created_at: '2026-11-07T10:00:02Z' },
      { ...tx('a', 'expense', 10, at, 'bank'), created_at: '2026-11-07T10:00:01Z' },
    ] });
    expect(result.get('a')[0]).toEqual(expect.objectContaining({ before: 100, value: 90 }));
    expect(result.get('b')[0]).toEqual(expect.objectContaining({ before: 90, value: 85 }));
  });

  test('an accounting posting earlier in time is part of the before value and has no detail row of its own', () => {
    const accounts = [a('bank', 100)];
    const result = buildTransactionRunningBalances({ accounts,
      transactions: [tx('spend', 'expense', 10, '2026-11-08T10:00:00Z', 'bank')],
      postings: [{ ...tx('fee', 'expense', 1, '2026-11-07T10:00:00Z', 'bank'), source: 'accounting_event' }] });
    expect(result.get('spend')[0]).toEqual(expect.objectContaining({ before: 99, value: 89 }));
    expect(result.has('fee')).toBe(false);
  });
});
