/** MOVO stores fiat ledger amounts to two decimal places. Round each posting before summing. */
export function moneyCents(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return NaN;
  const [coefficient, exponent = '0'] = Math.abs(number).toString().split('e');
  const cents = Math.round(Number(`${coefficient}e${Number(exponent) + 2}`));
  return Number.isSafeInteger(cents) ? Math.sign(number) * cents : NaN;
}

export const roundMoney = value => moneyCents(value) / 100;

/**
 * A ledger amount the database will accept: greater than zero after rounding to cents and no larger than the
 * ledger CHECK (amount < 90071992547409.91, i.e. cents stay a safe integer). Returns NaN otherwise, so callers
 * reject exactly what the server would, instead of at a later, opaque failure.
 */
export function positiveMoney(value) {
  const cents = moneyCents(value);
  return Number.isSafeInteger(cents) && cents > 0 && cents < Number.MAX_SAFE_INTEGER ? cents / 100 : NaN;
}

export function sumMoney(values) {
  const cents = values.reduce((sum, value) => {
    const next = moneyCents(value);
    const total = sum + next;
    return Number.isSafeInteger(total) ? total : NaN;
  }, 0);
  return Number.isSafeInteger(cents) ? cents / 100 : NaN;
}
