import { minor, decimal, currencyText, total, prorate, shiftDay, civilDay } from './units';
test('ISO precision, safe totals and deterministic rounding', () => {
  expect(total([minor('0.1', 'PHP'), minor('0.20', 'PHP')])).toBe(30);
  expect(minor('1.005', 'PHP', true)).toBe(101);
  expect(minor('-1.005', 'PHP', true)).toBe(-101);
  expect(minor('100', 'JPY')).toBe(100);
  expect(minor('0.001', 'KWD')).toBe(1);
  expect(decimal(-1, 'KWD')).toBe('-0.001');
  expect(currencyText(-1, 'USD', 'en-US')).toBe('-$0.01');
  expect(currencyText(Number.MAX_SAFE_INTEGER, 'USD', 'en-US')).toBe('$90,071,992,547,409.91');
  expect(prorate(1001, 1, 2)).toBe(501);
  expect(prorate(-1001, 1, 2)).toBe(-501);
  expect(prorate(Number.MAX_SAFE_INTEGER, 30, 30)).toBe(Number.MAX_SAFE_INTEGER);
  expect(() => total([Number.MAX_SAFE_INTEGER, 1])).toThrow();
  expect(() => minor('10.1', 'JPY')).toThrow();
  expect(() => minor('12', 'ZZZ')).toThrow();
  for (const x of [null, undefined, {}, '1e5', '1,23', '', '999999999999999.99', Infinity, NaN]) expect(() => minor(x, 'PHP')).toThrow();
});
test('day arithmetic crosses daylight savings, leap day and year boundaries', () => {
  expect(shiftDay('2026-03-08', 1)).toBe('2026-03-09');
  expect(shiftDay('2028-02-28', 2)).toBe('2028-03-01');
  expect(shiftDay('2026-01-01', -1)).toBe('2025-12-31');
  expect(() => civilDay('2026-02-29')).toThrow();
});
