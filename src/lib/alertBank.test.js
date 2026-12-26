/** Which bank an alert belongs to: the app that sent it decides, never the payee, the store or a look-alike name. */
import { parseMessage } from './automationInputs/messageText';
import { accountFor } from './automationInputs/payment';
import { INSTITUTIONS } from './institutions';
import { matchAccount } from './autoLog';

const now = new Date('2026-12-24T10:00:00+08:00');
const hint = (app, text) => { const read = parseMessage(text, { app, now }); return read.ok ? read.accountHint : read.reason; };
const account = (id, name, account_type, institution_name = name) => ({ id, name, account_type, institution_name });
const MINE = [
  account('gcash', 'GCash', 'e_wallet'), account('cash', 'Cash', 'cash', null), account('maya', 'Maya', 'e_wallet'),
  account('bpi', 'BPI Savings', 'bank', 'BPI'), account('ub', 'UnionBank', 'bank'), account('gotyme', 'Everyday', 'bank', 'GoTyme Bank'),
  account('land', 'Payroll', 'bank', 'Land Bank of the Philippines'), account('pnb', 'Philippine National Bank', 'bank'), account('mari', 'MariBank', 'bank'),
];
const PAID = 'You paid PHP 150.00 at Jollibee.';

test.each([
  ['MariBank', 'You have sent PHP 500.00 to GCash. Ref No. 77123456', 'MariBank'],
  ['Atome', 'You have received PHP 900.00 from BPI. Ref No. 77123456', 'Atome'],
  ['UnionBank Online', 'Transfer successful\nYou have transferred PHP 500.00 to GCash.', 'UnionBank'],
  ['com.globe.gcash.android', 'You have sent PHP 500.00 to BPI.', 'GCash'],
  ['Chase Mobile', PAID, 'Chase Mobile'],
])('%s: the app that sent the alert decides', (app, text, expected) => expect(hint(app, text)).toBe(expected));

test.each(['', 'bank', 'Messages', 'Shortcut Input', 'Shortcut Input › App', '[BANK APP]'])('without a usable app name (%j) only the alert’s own bank counts', app => {
  // The title of the alert, then the only bank in the body that is not the other party.
  expect(hint(app, 'GCash\nYou have sent PHP 500.00 to MARIA S. Ref No. 77123456')).toBe('GCash');
  expect(hint(app, 'UnionBank\nYou have transferred PHP 500.00 to GCash.')).toBe('UnionBank');
  expect(hint(app, 'You have paid P5.13 via GCash to PYMY Connect IQ on 10-04-26 03:01:06 AM.')).toBe('GCash');
  expect(hint(app, 'Your BDO card ending 1234 was used for PHP 2,500.00 at SM STORE')).toBe('BDO 1234');
  expect(hint(app, 'PHP 500.00 was transferred from your BPI account to GCash.')).toBe('BPI');
  expect(hint(app, 'BPI Amore Cashback Card\n₱1,250.00 paid at SM Supermarket')).toBe('BPI');
  // The payee, the sender and the store are never the person's bank, so nothing is guessed.
  expect(hint(app, 'You have sent PHP 500.00 to GCash.')).toBe('');
  expect(hint(app, 'You have received PHP 900.00 from BPI.')).toBe('');
  expect(hint(app, 'You paid PHP 150.00 at Maya Boutique.')).toBe('');
  expect(hint(app, 'You have sent PHP 500.00\nRecipient\nGCash')).toBe('');
  expect(hint(app, 'Transaction alert\nBPI: You paid PHP 150.00 at Jollibee.')).toBe('BPI');
  expect(hint(app, 'You paid PHP 500.00 using your BPI card and your BDO card.')).toBe('');
  // Between two of the person's own banks, the record is about the side the money left or reached.
  expect(hint(app, 'You transferred PHP 500.00 from your BPI account to your GCash account.')).toBe('BPI');
  expect(hint(app, 'You have received PHP 500.00 in your GCash account from your BPI account.')).toBe('GCash');
});

test('an alert of an unknown bank still says where it came from', () => {
  expect(parseMessage('You paid PHP 150.00.', { app: 'Atome', now }).merchant).toBe('Atome payment');
  expect(parseMessage('You paid PHP 150.00.', { app: 'Messages', now }).merchant).toBe('Bank payment');
});

test('Wallet alerts and shortcuts made for one bank read as before', () => {
  expect(hint('Wallet', 'BPI Amore Cashback Card\n₱1,250.00 at SM Supermarket')).toBe('BPI');
  expect(hint('Wallet', 'Maya Boutique\n₱180.00 with BPI Amore Card')).toBe('BPI');
  expect(hint('Wallet', 'Payment\nPHP 500.00 was debited from your BPI account.')).toBe('BPI');
  expect(hint('Wallet', 'My Travel Visa\n₱180.00 at Maya Boutique')).toBe('My Travel Visa');
  expect(hint('Google Wallet', 'Jollibee\nPHP 150.00 paid with BPI card 1234')).toBe('BPI 1234');
  expect(hint('GCash', 'You have paid P5.13 via GCash to PYMY Connect IQ on 10-04-26 03:01:06 AM. Ref. No. 342984713.')).toBe('GCash');
  expect(hint('BPI', 'Your account ending 4321 was debited PHP 20.00 at ATM')).toBe('BPI 4321');
  expect(hint('Land Bank of the Philippines', PAID)).toBe('Landbank');
});

test.each([
  ['GCash', 'gcash'], ['GCash 1234', 'gcash'], ['G-Xchange', 'gcash'], ['Maya 1234', 'maya'], ['BPI 4321', 'bpi'], ['UnionBank Online', 'ub'], ['GoTyme', 'gotyme'],
  ['Landbank', 'land'], ['Landbank 1234', 'land'], ['PNB', 'pnb'], ['PNB Digital', 'pnb'], ['MariBank', 'mari'], ['Cash', 'cash'],
])('%s finds one account and never a look-alike', (value, id) => {
  expect(accountFor(MINE, value)?.id).toBe(id);
  expect(matchAccount(value, MINE)?.id).toBe(id);
});

test.each([['grab', 'GrabPay'], ['shopee', 'ShopeePay'], ['metro', 'Metrobank'], ['union', 'UnionBank'], ['my bpi', 'BPI Savings'], ['cash', 'Cash']])('a spoken start of a name (%s) still finds %s', (spoken, name) => {
  const accounts = ['GrabPay', 'ShopeePay', 'Metrobank', 'UnionBank', 'BPI Savings', 'GCash', 'Cash'].map(each => account(each, each, each === 'Cash' ? 'cash' : 'bank', null));
  expect(accountFor(accounts, spoken)?.id).toBe(name);
  expect(accountFor(accounts.filter(each => each.name !== 'Cash'), 'cash')).toBeNull();
});

test.each(['Cashback Card', 'RCBC', 'Visa 1234', '1234'])('%s names none of them on the server', value => expect(accountFor(MINE, value)).toBeNull());

test('a short name still finds the longer one, and two accounts of one bank are not guessed', () => {
  expect(accountFor([account('citi', 'Citibank', 'bank'), account('cash', 'Cash', 'cash', null)], 'Citi Mobile')?.id).toBe('citi');
  expect(accountFor([...MINE, account('bpi2', 'BPI Checking', 'bank', 'BPI')], 'BPI 4321')).toBeNull();
});

const PH = INSTITUTIONS.filter(item => item.country === 'PH');
test('every Philippine bank MOVO lists reaches its own account from its app, by name or short name', () => {
  const missed = [];
  for (const bank of PH) for (const app of [bank.name, ...bank.aliases]) for (const tail of ['', ' Card ending 1234.']) {
    const accounts = [account('it', bank.name, bank.kind === 'ewallet' ? 'e_wallet' : 'bank'), account('cash', 'Cash', 'cash', null), account('other', 'Savings', 'bank', 'Another Savings')];
    const found = accountFor(accounts, hint(app, PAID + tail));
    if (found?.id !== 'it') missed.push([bank.name, app, tail, found?.name]);
  }
  expect(missed).toEqual([]);
});
