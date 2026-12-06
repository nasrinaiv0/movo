import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';

// Exact expression from src/lib/scheduledTransactions.js (blob 6f974db3...).
const validAmount = value => { const n=Number(value); if(!Number.isFinite(n)||n<=0||n>=1e16) throw new Error('Enter an amount greater than zero.'); return Math.round(n*100)/100; };
// Existing shared helper: src/lib/moneyMath.js (blob ef7f8e1...).
function moneyCents(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return NaN;
  const [coefficient, exponent = '0'] = Math.abs(number).toString().split('e');
  const cents = Math.round(Number(`${coefficient}e${Number(exponent) + 2}`));
  return Number.isSafeInteger(cents) ? Math.sign(number) * cents : NaN;
}

// Review-only contract, NOT an integrated MOVO implementation. Exact decimal
// strings as RPC input avoid intermediate float rounding at large magnitudes.
// Reject overprecision rather than silently changing a user-entered amount.
function canonicalScheduledAmount(input) {
  if (typeof input !== 'string' || input.length > 32 || !/^\d+(?:\.\d{1,2})?$/.test(input)) {
    throw new Error('Enter a positive decimal amount with no more than two decimal places');
  }
  const [whole, fractional = ''] = input.split('.');
  const cents = BigInt(whole) * 100n + BigInt(fractional.padEnd(2, '0') || '0');
  // Actual validated transactions_safe_cents CHECK uses a strict upper bound.
  if (cents <= 0n || cents >= 9007199254740991n) throw new Error('Amount outside supported ledger range');
  return `${cents / 100n}.${String(cents % 100n).padStart(2, '0')}`;
}
const cases = JSON.parse(readFileSync(new URL('./amount-cases.json', import.meta.url)));

test('REPRODUCED: current scheduling rounds 1.005 to 1.00 instead of the shared helper 1.01', () => {
  assert.equal(validAmount('1.005'), 1);
  assert.equal(moneyCents('1.005'), 101);
});
test('REPRODUCED: a positive sub-cent amount is accepted by the JS validator as zero', () => {
  assert.equal(validAmount('0.001'), 0);
});
test('REPRODUCED: schedule validator accepts an amount outside the validated transaction limit', () => {
  assert.equal(validAmount('100000000000000'), 100000000000000);
  assert.ok(validAmount('100000000000000') >= 90071992547409.91);
});
test('REPRODUCED: the JS Number representation loses cents near the ledger ceiling', () => {
  assert.equal(String(validAmount('90071992547409.01')), '90071992547409.02');
});
for (const c of cases) test('proposed exact-decimal boundary: ' + c.label, () => {
  if (c.expected === null) assert.throws(() => canonicalScheduledAmount(c.input));
  else assert.equal(canonicalScheduledAmount(c.input), c.expected);
});
