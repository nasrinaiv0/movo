/** MOVO stores fiat ledger amounts to two decimal places. Round each posting before summing. */
export function moneyCents(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return NaN;
  const [coefficient, exponent = '0'] = Math.abs(number).toString().split('e');
  const cents = Math.round(Number(`${coefficient}e${Number(exponent) + 2}`));
  return Number.isSafeInteger(cents) ? Math.sign(number) * cents : NaN;
}

export const roundMoney = value => moneyCents(value) / 100;

function decimalCents(value) {
  const match = /^\+?(\d*)(?:\.(\d*))?(?:e([+-]?\d+))?$/i.exec(String(value).trim());
  if (!match) return NaN;
  const [, whole, fraction = '', exponent = '0'] = match;
  const digits = (whole + fraction).replace(/^0+/, '');
  if (!digits) return 0;
  const point = digits.length + Number(exponent) - fraction.length + 2;
  if (point < 0) return 0;
  if (point > 16) return NaN;
  const cents = Number(digits.slice(0, point).padEnd(point, '0'));
  return cents + (Number(digits[point]) >= 5 ? 1 : 0);
}

/**
 * Positive, rounded amounts below the ledger CHECK bound (90071992547409.91).
 * Parse the user's decimal before converting to Number, then require a lossless cent round trip.
 */
export function positiveMoney(value) {
  const cents = decimalCents(value);
  if (!Number.isSafeInteger(cents) || cents <= 0 || cents >= Number.MAX_SAFE_INTEGER) return NaN;
  const amount = cents / 100;
  return decimalCents(amount) === cents ? amount : NaN;
}

export function sumMoney(values) {
  const cents = values.reduce((sum, value) => {
    const next = moneyCents(value);
    const total = sum + next;
    return Number.isSafeInteger(total) ? total : NaN;
  }, 0);
  return Number.isSafeInteger(cents) ? cents / 100 : NaN;
}
