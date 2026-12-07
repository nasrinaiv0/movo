import { moneyCents, roundMoney, sumMoney, positiveMoney } from './moneyMath';

test('rounds decimal ties symmetrically and sums cents without floating-point residue', () => {
  expect(roundMoney(1.005)).toBe(1.01);
  expect(roundMoney(-1.005)).toBe(-1.01);
  expect(sumMoney([0.1, 0.2, -0.3])).toBe(0);
  expect(moneyCents(1e30)).toBeNaN();
  expect(moneyCents(Infinity)).toBeNaN();
});

test('an invalid posting or unsafe intermediate total cannot silently disappear', () => {
  expect(sumMoney([10, NaN])).toBeNaN();
  expect(sumMoney([10, Infinity])).toBeNaN();
  expect(sumMoney([10, 1e16])).toBeNaN();
  expect(sumMoney([90071992547409, 1, -1])).toBeNaN();
});

describe('positiveMoney (ledger-acceptable amounts)', () => {
  it('rounds with the string-exponent rule, not Math.round(n * 100)', () => {
    expect(positiveMoney(1.005)).toBe(1.01);
    expect(positiveMoney('12.345')).toBe(12.35);
  });
  it('rejects amounts that round to zero or are not positive', () => {
    for (const bad of [0.001, 0.004, 0, -1, '', 'abc', NaN, Infinity, null, undefined]) expect(positiveMoney(bad)).toBeNaN();
  });
  it('rejects what the ledger CHECK (< 90071992547409.91) would reject', () => {
    expect(positiveMoney(90071992547409.9)).toBe(90071992547409.9);
    expect(positiveMoney('90071992547409.91')).toBeNaN();
    expect(positiveMoney('90071992547409.905')).toBeNaN();
    expect(positiveMoney(90071992547410)).toBeNaN();
    expect(positiveMoney(1e16)).toBeNaN();
    expect(positiveMoney(1e17)).toBeNaN();
  });
  it('never substitutes another cent for an unrepresentable input', () => {
    expect(positiveMoney('90071992547409.87')).toBeNaN();
    expect(positiveMoney('90071992547409.89')).toBe(90071992547409.89);
    expect(positiveMoney('1.005e0')).toBe(1.01);
    expect(positiveMoney('000.005')).toBe(0.01);
  });
});
