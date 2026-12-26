import { KNOWN_CURRENCIES } from '../lib/fx';

// Simulations use integers in the selected currency. No changes to MOVO's
// two-decimal persisted ledger or automatic rounding of typed assumptions.
const precisions = new Map<string, number>();
export function digits(code: string) {
  if (!KNOWN_CURRENCIES.includes(code)) throw new RangeError('unknown_currency');
  if (!precisions.has(code)) {
    const places = new Intl.NumberFormat('en', { style: 'currency', currency: code }).resolvedOptions().maximumFractionDigits;
    if (places == null || places < 0 || places > 4) throw new RangeError('unsupported_precision');
    precisions.set(code, places);
  }
  return precisions.get(code)!;
}
export function safe(value: number) {
  if (!Number.isSafeInteger(value)) throw new RangeError('unsafe_total');
  return value || 0;
}
export function total(values: readonly number[]) {
  return values.reduce((sum, item) => safe(sum + safe(item)), 0);
}
export function minor(amount: string | number, code: string, round = false) {
  if (typeof amount !== 'string' && typeof amount !== 'number') throw new RangeError('invalid_amount');
  const text = String(amount).trim();
  const parts = /^(-?)(\d{1,16})(?:\.(\d{1,20}))?$/.exec(text);
  if (!parts) throw new RangeError('invalid_amount');
  const [, sign, whole, fraction = ''] = parts;
  const places = digits(code);
  if (!round && /[1-9]/.test(fraction.slice(places))) throw new RangeError('unsupported_precision');
  const units = Number(whole + fraction.slice(0, places).padEnd(places, '0'));
  const result = safe(units + (Number(fraction[places]) >= 5 ? 1 : 0));
  return sign && result ? -result : result;
}
// Apply a rational rate exactly, rounding halves away from zero once per period.
export function prorate(units: number, numerator: number, denominator: number) {
  if (safe(denominator) <= 0) throw new RangeError('invalid_period');
  const product = BigInt(safe(units)) * BigInt(safe(numerator));
  const divisor = BigInt(denominator);
  const half = divisor / BigInt(2);
  return safe(Number((product + (product < BigInt(0) ? -half : half)) / divisor));
}
export function decimal(units: number, code: string) {
  const places = digits(code);
  const raw = String(Math.abs(safe(units))).padStart(places + 1, '0');
  return (units < 0 ? '-' : '') + (places ? raw.slice(0, -places) + '.' + raw.slice(-places) : raw);
}
export function currencyText(units: number, code: string, locale: string) {
  // Format the integral part as BigInt to avoid a lost cent near Number.MAX_SAFE_INTEGER.
  const [whole, fraction] = decimal(units, code).split('.');
  const fmt = new Intl.NumberFormat(locale, { style: 'currency', currency: code });
  const value = whole === '-0' ? -0 : BigInt(whole);
  return fmt.formatToParts(value).map(p => p.type === 'fraction' ?
    new Intl.NumberFormat(locale, { minimumIntegerDigits: fraction.length, useGrouping: false }).format(Number(fraction)) : p.value).join('');
}
export function civilDay(key: string) {
  if (!/^\d{4}-\d\d-\d\d$/.test(key)) throw new RangeError('invalid_date');
  const time = Date.parse(key + 'T00:00:00Z');
  if (!Number.isFinite(time) || new Date(time).toISOString().slice(0, 10) !== key) throw new RangeError('invalid_date');
  return time / 86400000;
}
export const shiftDay = (key: string, delta: number) => new Date((civilDay(key) + safe(delta)) * 86400000).toISOString().slice(0, 10);
