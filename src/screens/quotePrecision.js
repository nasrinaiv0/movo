// Screen-only prices. Ledger and payment rounding stay in the money library.
export function quoteDigits(value) {
  if (value !== 0 && Math.abs(value) < 1e-14) return { notation: 'scientific', maximumSignificantDigits: 8 };
  const leading = value ? Math.max(0, -Math.floor(Math.log10(Math.abs(value)))) : 0;
  return { maximumFractionDigits: Math.min(20, leading + 6) };
}
