// Fictional parser inputs in supported formats. These must stay valid for
// the recognizers. Source and action names match the iOS Shortcuts metadata.
export const SAMPLES = {
  notifications: { text: 'Payment successful\nYou paid ₱150.00 to Sample Cafe.', app: 'Maya' },
  wallet: { text: 'Sample Visa\n₱150.00 at Sample Cafe' },
  'applepay-alerts': { text: 'Apple Pay\nYour card was charged PHP 150.00 at Sample Cafe.', app: 'BPI' },
  sms: { text: 'You received PHP 1,500.00 from Sample Store. Ref No. TEST12345.', app: 'GCash' },
  voice: { text: 'I spent 150 pesos on lunch using my Cash account' },
  applepay: { amount: '150.00', merchant: 'Sample Cafe', account: 'Sample Visa' },
};
export const SPOKEN = [
  ['Expense', SAMPLES.voice.text],
  ['Income', 'I received 2,000 pesos from work to my Savings account'],
  ['Transfer', 'I transferred 500 from Cash to Savings'],
];
export const INPUTS = {
  notifications: 'Bank or wallet app', wallet: 'Apple Wallet', 'applepay-alerts': 'Apple Pay issuer', sms: 'Bank SMS',
};
export const shortcutAction = mode => mode === 'voice' ? 'Review a spoken transaction in MOVO'
    : mode === 'applepay' ? 'Review an Apple Pay purchase in MOVO' : 'Review a payment alert in MOVO';
