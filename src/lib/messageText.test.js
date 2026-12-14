const { parseMessage } = require('../../api/_lib/messageText');

const now = new Date('2026-10-05T00:00:00Z');
const read = (text, app = 'GCash') => parseMessage(text, { app, now });

describe('bank and e-wallet payment messages', () => {
  test('a GCash QR payment: amount, payee, Philippine date and time, reference, account', () => {
    expect(read('You have paid P5.13 via GCash to PYMY Connect IQ on 10-04-26 03:01:06 AM. Ref. No. 342984713. QRPH Invoice No. 162111.342984713.')).toMatchObject({
      ok: true, type: 'expense', transfer: false, amount: 5.13, currency: 'PHP', merchant: 'PYMY Connect IQ', reference: '342984713', accountHint: 'GCash', occurredAt: '2026-10-03T19:01:06.000Z',
    });
  });

  test('money received is income from the sender; the balance is not taken as the amount', () => {
    expect(read('You have received PHP 1,500.00 of GCash from JUAN D. on 10-04-26 09:15 PM. Your new balance is PHP 2,345.10. Ref. No. 9012345678.')).toMatchObject({
      ok: true, type: 'income', transfer: false, amount: 1500, merchant: 'JUAN D', reference: '9012345678',
    });
  });

  test('sending money is a transfer out; phone numbers are not kept in the name', () => {
    const r = read('You have sent PHP 500.00 to MARIA S. 09171234567 on 10-03-26 1:05 PM. Ref No. 7788990011. Never share your MPIN or OTP.');
    expect(r).toMatchObject({ ok: true, type: 'expense', transfer: true, amount: 500, merchant: 'MARIA S', reference: '7788990011' });
  });

  test('cash in is a transfer into the wallet', () => {
    expect(read('You have successfully cashed in PHP 2,000.00 from BPI to your GCash. Ref. No. 5566778899')).toMatchObject({ ok: true, type: 'income', transfer: true, amount: 2000, merchant: 'BPI' });
  });

  test('a bank card purchase reads the store and the last four digits', () => {
    expect(read('BDO: Your account ending 1234 was debited PHP 1,250.00 for a purchase at SM SUPERMARKET on Oct 3, 2026 7:40 PM.', 'BDO')).toMatchObject({
      ok: true, type: 'expense', amount: 1250, merchant: 'SM SUPERMARKET', accountHint: 'BDO 1234', occurredAt: '2026-10-03T11:40:00.000Z',
    });
  });

  test('one-time codes, log-in alerts and promos are not transactions', () => {
    expect(read('Your OTP is 482913. Do not share this with anyone.')).toEqual({ ok: false, reason: 'not_a_transaction' });
    expect(read('482913 is your GCash verification code.')).toEqual({ ok: false, reason: 'not_a_transaction' });
    expect(read('New log-in to your Maya account from an iPhone.')).toEqual({ ok: false, reason: 'not_a_transaction' });
    expect(read('Get 50% off with promo code SAVE50!')).toEqual({ ok: false, reason: 'not_a_transaction' });
    expect(read('Your GCash balance is PHP 120.00.')).toEqual({ ok: false, reason: 'not_a_transaction' });
  });

  test('a payment message without an amount asks for review instead of guessing', () => {
    expect(read('You have paid via GCash to Store X.')).toEqual({ ok: false, reason: 'amount_missing' });
    expect(read('')).toEqual({ ok: false, reason: 'empty' });
  });

  test('SMS can read a foreign-currency charge and its transaction ID', () => {
    expect(read('Your card ending 4321 was charged USD 14.50 at EXAMPLE STORE. Txn ID BUY-123456.', 'BPI')).toMatchObject({
      ok: true, currency: 'USD', amount: 14.50, merchant: 'EXAMPLE STORE', accountHint: 'BPI 4321', reference: 'BUY-123456',
    });
  });

  test('declined attempts are ignored and competing amounts go to review', () => {
    expect(read('Declined transaction. An attempted purchase of PHP 820.00 at EXAMPLE STORE.')).toEqual({ ok: false, reason: 'not_a_transaction' });
    expect(read('Your purchase of PHP 820.00 at EXAMPLE STORE was declined.')).toEqual({ ok: false, reason: 'not_a_transaction' });
    expect(read('Your card was used for PHP 100.00 at EXAMPLE STORE. Declined due to insufficient funds.')).toEqual({ ok: false, reason: 'not_a_transaction' });
    expect(read('You paid PHP 820.00 or USD 14.50 at EXAMPLE STORE.')).toEqual({ ok: false, reason: 'amount_ambiguous' });
    expect(read('You paid ¥820.00 at EXAMPLE STORE.')).toEqual({ ok: false, reason: 'amount_missing' });
  });

  test('localized amounts use the entire numeric token or go to review', () => {
    expect(read('Card purchase of 12,50 EUR at Cafe.')).toMatchObject({ ok: true, amount: 12.5, currency: 'EUR' });
    expect(read('Card purchase of 1.234,56 EUR at Cafe.')).toMatchObject({ ok: true, amount: 1234.56, currency: 'EUR' });
    expect(read('Card purchase of EUR 1 234.56 at Cafe.')).toMatchObject({ ok: true, amount: 1234.56, currency: 'EUR' });
    expect(read('Card purchase of 1 234,56 EUR at Cafe.')).toMatchObject({ ok: true, amount: 1234.56, currency: 'EUR' });
    expect(read('Card purchase of EUR 1’234.50 at Cafe.')).toMatchObject({ ok: true, amount: 1234.5, currency: 'EUR' });
    expect(read('Card purchase of 1,23.456 EUR at Cafe.')).toEqual({ ok: false, reason: 'amount_ambiguous' });
  });

  test.each([
    'Pending card purchase for PHP 2000.00 at Shop.',
    'Your purchase of PHP 500.00 at Shop is pending.',
    'Transaction was not approved. Your card was used for PHP 100 at Shop.',
    'BPI: Please use code 123456 to verify purchase of PHP 100.00 at Shop.',
    'BPI: To verify your purchase of PHP 100.00 at Shop, enter 123456.',
  ])('does not convert an unconfirmed event into a payment (%s)', text => {
    expect(read(text)).toEqual({ ok: false, reason: 'not_a_transaction' });
  });
});

describe('app push notifications (title and body joined by the shortcut)', () => {
  const push = (title, body, app) => read(`${title}\n${body}`, app);

  test('short e-wallet pushes with “You’ve” and curly apostrophes', () => {
    expect(push('Payment successful', 'You’ve paid ₱150.00 to Jollibee. Ref No. 1234567890', 'GCash')).toMatchObject({ ok: true, type: 'expense', amount: 150, merchant: 'Jollibee', reference: '1234567890' });
    expect(push('Money received', "You've received ₱1,000.00 from JUAN D.", 'GCash')).toMatchObject({ ok: true, type: 'income', amount: 1000, merchant: 'JUAN D' });
    expect(push('Maya', 'You paid ₱250.00 to MERALCO.', 'Maya')).toMatchObject({ ok: true, type: 'expense', amount: 250, merchant: 'MERALCO', accountHint: 'Maya' });
    expect(push('Maya', 'You received ₱500.00 from Ana R.', 'Maya')).toMatchObject({ ok: true, type: 'income', amount: 500, merchant: 'Ana R' });
  });

  test('a card “was used” alert from a bank app is an expense at the store', () => {
    expect(push('BDO Card Alert', 'Your BDO card ending 1234 was used for PHP 2,500.00 at SM STORE on Oct 3, 2026 7:40 PM.', 'BDO')).toMatchObject({
      ok: true, type: 'expense', amount: 2500, merchant: 'SM STORE', accountHint: 'BDO 1234',
    });
    expect(push('Transaction alert', 'A transaction of PHP 899.00 was made on your card ending 4321 at SHOPEE.', 'UnionBank')).toMatchObject({ ok: true, type: 'expense', amount: 899, merchant: 'SHOPEE', accountHint: 'UnionBank 4321' });
  });

  test('a Wallet alert identifies the issuer from the card, even if a merchant mentions a different bank', () => {
    expect(read('You paid PHP 650.00 at BPI Shop with your BDO card ending 4321 via Google Pay.', 'Google Wallet'))
      .toMatchObject({ ok: true, accountHint: 'BDO 4321', amount: 650 });
  });

  test('a bill payment confirmation that mentions the amount due is still logged', () => {
    expect(push('Bills payment', 'You have paid PHP 3,200.00 to MERALCO. Amount due: PHP 0.00. Ref No. 55667788', 'GCash')).toMatchObject({ ok: true, type: 'expense', amount: 3200, merchant: 'MERALCO' });
  });

  test('amounts written without a space or with “PHP1,000” still read', () => {
    expect(push('Transfer successful', "You've successfully transferred PHP1,000.00 to MARIA S.", 'BPI')).toMatchObject({ ok: true, type: 'expense', transfer: true, amount: 1000 });
  });

  test('push notifications that are not money movements are ignored', () => {
    expect(push('Security alert', 'New log-in to your GCash account on an iPhone.', 'GCash')).toEqual({ ok: false, reason: 'not_a_transaction' });
    expect(push('GCash', 'Your one-time PIN is 123456. Do not share it.', 'GCash')).toEqual({ ok: false, reason: 'not_a_transaction' });
    expect(push('Limited offer!', 'Get ₱50 cashback when you pay bills today. Chance to win ₱10,000!', 'GCash')).toEqual({ ok: false, reason: 'not_a_transaction' });
    expect(push('GCash', 'Get ₱50 cashback when you pay bills today.', 'GCash')).toEqual({ ok: false, reason: 'not_a_transaction' });
    expect(push('Limited-time offer', 'Cash in now and get up to ₱100 off on load.', 'Maya')).toEqual({ ok: false, reason: 'not_a_transaction' });
    expect(push('Statement ready', 'Your October statement is ready. Total amount due PHP 3,200.00.', 'BPI')).toEqual({ ok: false, reason: 'not_a_transaction' });
  });
});

describe('Apple Wallet payment notifications (online, in-app and tap)', () => {
  const wallet = (title, body) => parseMessage(`${title}\n${body}`, { app: 'Wallet', now });

  test('the card name is the title and the body is the amount and store', () => {
    expect(wallet('BPI Amore Cashback Card', '₱1,250.00 at SM Supermarket')).toMatchObject({
      ok: true, type: 'expense', transfer: false, amount: 1250, currency: 'PHP', merchant: 'SM Supermarket', accountHint: 'BPI',
    });
  });

  test('an online purchase keeps a web store name', () => {
    expect(wallet('Metrobank Platinum Mastercard', 'PHP 549.00 at Netflix.com')).toMatchObject({ ok: true, type: 'expense', amount: 549, merchant: 'Netflix.com', accountHint: 'Metrobank' });
  });

  test('a card named by the person (no known bank) is still the account hint', () => {
    expect(wallet('My Travel Visa', '₱150.00 at Jollibee')).toMatchObject({ ok: true, amount: 150, merchant: 'Jollibee', accountHint: 'My Travel Visa' });
  });

  test('without a readable store it is an Apple Pay purchase, never a bank payment', () => {
    expect(wallet('BDO Visa', '₱320.00')).toMatchObject({ ok: true, type: 'expense', amount: 320, merchant: 'Apple Pay purchase', accountHint: 'BDO' });
  });

  test('a refund is income from the store', () => {
    expect(wallet('BDO Visa', 'Refund of ₱300.00 from Lazada')).toMatchObject({ ok: true, type: 'income', amount: 300, merchant: 'Lazada' });
  });

  test('declined and pending payments are not logged', () => {
    expect(wallet('BDO Visa', 'Payment declined: ₱300.00 at Lazada')).toMatchObject({ ok: false, reason: 'not_a_transaction' });
    expect(wallet('BDO Visa', 'Pending transaction of ₱300.00 at Lazada')).toMatchObject({ ok: false, reason: 'not_a_transaction' });
  });

  test('Wallet notices that are not payments are ignored, not kept for review', () => {
    for (const [title, body] of [
      ['BPI Visa', 'Your card is ready to use with Apple Pay.'],
      ['Order update', 'Your order from Lazada has shipped.'],
      ['Boarding pass', 'Your flight PR 101 boards at 7:40 AM.'],
    ]) expect(wallet(title, body)).toMatchObject({ ok: false, reason: 'not_a_transaction' });
  });

  test('the store can be the title, with the card named after "with"', () => {
    expect(wallet('Starbucks', '₱180.00 with BPI Amore Card')).toMatchObject({ ok: true, type: 'expense', amount: 180, merchant: 'Starbucks', accountHint: 'BPI' });
    expect(wallet('Lazada', 'You paid ₱799.00 with Metrobank Visa')).toMatchObject({ ok: true, amount: 799, merchant: 'Lazada', accountHint: 'Metrobank' });
    expect(wallet('Coffee Project', '₱220.00 with My Travel Visa')).toMatchObject({ ok: true, amount: 220, merchant: 'Coffee Project', accountHint: 'My Travel Visa' });
  });

  test('"was approved" is not part of the store name', () => {
    expect(wallet('BDO Visa', 'Purchase of PHP 2,000.00 at Shopee was approved')).toMatchObject({ ok: true, amount: 2000, merchant: 'Shopee', accountHint: 'BDO' });
  });

  test('Google Wallet alerts are read as before', () => {
    expect(read('You paid PHP 650.00 at BPI Shop with your BDO card ending 4321 via Google Pay.', 'Google Wallet'))
      .toMatchObject({ ok: true, accountHint: 'BDO 4321', amount: 650 });
  });
});

test('a store name containing "fee" or "bal" letters is not read as a fee or balance', () => {
  expect(parseMessage('You paid PHP 150.00 at Coffee Bean. Ref No. 12345678', { app: 'BPI', now })).toMatchObject({ ok: true, amount: 150 });
  expect(parseMessage('You paid PHP 150.00 at Coffee Bean. Conv. fee PHP 10.00', { app: 'BPI', now })).toMatchObject({ ok: true, amount: 150 });
});
