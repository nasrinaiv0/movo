import { readShortcutDraft, shortcutForm, validShortcutAccounts } from './shortcutDraft';
import { dayKey } from './format';
import { NEEDS_REVIEW } from './categories';

const now = new Date('2026-12-14T12:34:56+08:00');
const read = request => readShortcutDraft(request, now);
const accounts = [
  { id: 'bank', name: 'Savings', mask: '9087', institution_name: 'BPI', currency: 'PHP' },
  { id: 'cash', name: 'Cash', currency: 'PHP' },
  { id: 'old', name: 'Cash', is_archived: true, currency: 'PHP' },
  { id: 'eu', name: 'Travel', currency: 'EUR' },
];
const formFor = request => shortcutForm(read(request), accounts);

test.each([
  [{ kind: 'expense', amount: '20.50', merchant: 'Cafe', account: 'Cash' }, 'expense', 'siri_shortcut', '20.5', 'cash'],
  [{ kind: 'income', amount: '500', merchant: 'Work', account: 'Savings' }, 'income', 'siri_shortcut', '500', 'bank'],
  [{ kind: 'applepay', amount: 45, merchant: 'Cafe', account: 'Visa ••9087' }, 'expense', 'applepay', '45', 'bank'],
  [{ kind: 'voice', text: 'I received 2,000 pesos from work to my Savings account' }, 'income', 'siri_shortcut', '2000', 'bank'],
  [{ kind: 'voice', text: 'I spent one hundred and fifty pesos on lunch using my Cash account' }, 'expense', 'siri_shortcut', '150', 'cash'],
  [{ kind: 'voice', text: 'Gumastos ako ng dalawang daan sa tricycle gamit ang Cash' }, 'expense', 'siri_shortcut', '200', 'cash'],
  [{ kind: 'voice', text: 'I received two thousand thirty-five pesos from work to my Savings account' }, 'income', 'siri_shortcut', '2035', 'bank'],
  [{ kind: 'notifications', text: 'BPI\nYou paid PHP 250.00 at Sample Cafe.' }, 'expense', 'notification', '250', 'bank'],
  [{ kind: 'sms', text: 'You received PHP 1,500.00 from Sample Store.', app: 'BPI' }, 'income', 'bank', '1500', 'bank'],
  [{ kind: 'wallet', text: 'BPI Card\n₱150.00 at Sample Cafe' }, 'expense', 'notification', '150', 'bank'],
  [{ kind: 'applepay-alerts', app: 'BPI', text: 'Apple Pay\nYour card was charged PHP 150.00 at Sample Cafe.' }, 'expense', 'notification', '150', 'bank'],
])('builds the correct review for %o', (request, type, source, amount, account) => {
  expect(read(request).ok).toBe(true);
  expect(formFor(request)).toMatchObject({
    transaction_type: type, source, amount, account_id: account, occurred_at: dayKey(now),
    time: now.toTimeString().slice(0, 8), transfer_to_account_id: '',
  });
});

test('Shortcuts can specify the actual transaction date and restrict choices to its currency', () => {
  const occurredAt = '2026-12-10T12:30:56Z';
  const request = { kind: 'applepay', merchant: 'Cafe', amount: 4, currency: ' eur ', occurredAt };
  expect(read(request)).toMatchObject({ currency: 'EUR', occurredAt });
  expect(formFor(request)).toMatchObject({ account_id: 'eu', occurred_at: dayKey(new Date(occurredAt)), time: new Date(occurredAt).toTimeString().slice(0, 8) });
  expect(formFor({ ...request, account: 'Cash' }).account_id).toBe('');
  expect(read({ kind: 'voice', text: 'I spent ninety-nine pesos at 7-Eleven using Cash' })).toMatchObject({ merchant: '7-Eleven', amount: 99 });
  expect(read({ kind: 'voice', text: 'I spent fifty pesos at Coffee Point' })).toMatchObject({ merchant: 'Coffee Point', amount: 50 });
});

test('the bridge cannot supply identity, device keys, hidden attachments or write instructions', () => {
  const request = {
    kind: 'sms', text: 'You paid PHP 250.00 at Coffee. Ref No. TEST12345. Hidden account details', app: 'BPI',
    autoLog: true, source: 'manual', ref: 'forged', key: 'secret', account_id: 'old', transaction_type: 'income',
    owner: 'stranger', receipt_path: 'secret', subscriptionPaymentId: 'secret', amount: '900',
  };
  const draft = read(request);
  const form = shortcutForm(draft, accounts);
  expect(form).toMatchObject({ account_id: 'bank', amount: '250', ref: 'TEST12345', transaction_type: 'expense', source: 'bank', receipt_path: '', note: '' });
  expect(JSON.stringify({ draft, form })).not.toMatch(/Hidden account details|secret|stranger|forged|autoLog|subscriptionPaymentId/);
});

test.each([
  { kind: 'transfer', amount: '500.00', from: ' Cash ', to: 'Savings' },
  { kind: 'voice', text: 'I transferred 500 from Cash to Savings' },
  { kind: 'voice', text: 'I transferred five hundred from Cash to Savings' },
  { kind: 'voice', text: 'Inilipat ko ang 500 mula sa Cash papunta sa Savings' },
])('one same-currency transfer between two owned accounts for %o', request => {
  const form = formFor(request);
  expect(form).toMatchObject({ transaction_type: 'transfer', amount: '500', account_id: 'cash', transfer_to_account_id: 'bank' });
  expect(validShortcutAccounts(form, accounts, '')).toBe(true);
  expect(validShortcutAccounts(form, accounts.slice(1), '')).toBe(false);
  expect(validShortcutAccounts({ ...form, transfer_to_account_id: 'cash' }, accounts, '')).toBe(false);
  expect(validShortcutAccounts({ ...form, transfer_to_account_id: 'eu' }, accounts, '')).toBe(false);
});

test('ambiguous, foreign, archived and unknown accounts never silently replace the requested account', () => {
  const expense = read({ kind: 'expense', amount: '99.00', merchant: 'Cafe', account: 'Cash' });
  expect(shortcutForm(expense, [...accounts, { id: 'extra', name: 'Cash' }]).account_id).toBe('');
  expect(shortcutForm(expense, [accounts[2]]).account_id).toBe('');
  expect(shortcutForm(expense, [accounts[0]]).account_id).toBe('');
  expect(formFor({ kind: 'transfer', amount: 33, from: 'Cash', to: 'Travel' }).transfer_to_account_id).toBe('');
  expect(formFor({ kind: 'voice', text: 'I spent 12 euros on coffee using my Cash account' }).account_id).toBe('');
  expect(validShortcutAccounts({ account_id: 'cash' }, accounts, 'EUR')).toBe(false);
  expect(validShortcutAccounts({ account_id: 'old' }, accounts, 'PHP')).toBe(false);
  expect(shortcutForm(expense, accounts, { autoCategory: false }).category).toBe(NEEDS_REVIEW);
});

test.each([
  null, {}, { kind: 'constructor' }, { kind: 'unknown', text: 'I spent 1 on lunch' },
  ...['0', '-1', '1.123', '1e5', '5 and 8', '100000000', '0.00', '1.00\u00009', Infinity, NaN, true, {}]
    .map(amount => ({ kind: 'expense', amount, merchant: 'Lunch' })),
  { kind: 'expense', amount: 1, merchant: '  ' },
  ...['FAKE', '', 123].map(currency => ({ kind: 'income', amount: 10, merchant: 'Work', currency })),
  ...['2026-02-31T10:00:00Z', '2026-10-10', '2027-05-06T10:00:00Z', '2024-01-05T10:00:00Z', 0]
    .map(occurredAt => ({ kind: 'applepay', amount: 10, merchant: 'Cafe', occurredAt })),
  { kind: 'expense', amount: 1, merchant: 'a'.repeat(161) },
  { kind: 'transfer', amount: 5, from: 'Cash', to: ' cash' },
  { kind: 'transfer', amount: 5, from: 'Cash' },
  { kind: 'applepay-alerts', text: 'You paid PHP 20 at Sample Cafe.' },
  { kind: 'notifications', text: 'BPI\n₱20 at Cafe', app: 'Wallet' },
  { kind: 'wallet', text: 'BPI\n₱20 at Cafe declined' },
  { kind: 'wallet', text: 'Boarding pass\nFlight change costs PHP 100.' },
  { kind: 'sms', text: 'You paid ₱200 at Cafe.\nYour OTP is 123456.' },
  { kind: 'sms', text: 'You paid PHP 20 or PHP 30.' },
  { kind: 'sms', text: 'You paid PHP 20 at Store.' + 'x'.repeat(601) },
  { kind: 'voice', text: 'I spent -20 on lunch' },
  ...['one fifty', 'one and two', 'four point five', 'two hundred and', '2 thousand', 'one and a half']
    .map(amount => ({ kind: 'voice', text: 'I spent ' + amount + ' pesos on lunch' })),
  { kind: 'voice', text: 'I spent 20 pesos USD on lunch' },
  { kind: 'voice', text: 'I spent 150 on lunch and 30 on coffee' },
  { kind: 'voice', text: 'I will spend 100 on lunch tomorrow' },
  { kind: 'voice', text: 'I spent 20 on lunch ' + 'x'.repeat(301) },
])('rejects unsafe or ambiguous input %o', request => {
  expect(read(request)).toEqual({ ok: false });
});
