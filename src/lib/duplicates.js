/* A client-side warning only. The ledger owns idempotency. */
const DAY = 86400000;
const STOP = new Set(['the', 'and', 'inc', 'corp', 'store', 'shop', 'payment', 'purchase', 'pos', 'ph', 'co', 'ltd']);
const GENERIC = new Set(['cafe', 'coffee', 'restaurant', 'market', 'supermarket', 'food', 'bank', 'transfer', 'online', 'wallet']);
const tokens = value => String(value || '').toLowerCase().normalize('NFKD')
  .replace(/\p{M}/gu, '').split(/[^\p{L}\p{N}]+/u).filter(word => word && !STOP.has(word));

export function sameMerchant(a, b) {
  const left = tokens(a), right = tokens(b);
  const [short, long] = left.length <= right.length ? [left, right] : [right, left];
  // Allow a branch qualifier following a complete name, never a substring
  // or a single common category shared by different businesses.
  if (!short.length || !short.every((word, index) => word === long[index])) return false;
  if (short.length === 1 && GENERIC.has(short[0])) return false;
  return short.length === long.length || short.length > 1 || short[0].length >= 4;
}

/** Prefer the stored reference over the legacy note suffix. */
export function refOf(record) {
  const direct = String(record?.external_reference || record?.ref || '').trim();
  if (/^[a-z0-9_-]{4,40}$/i.test(direct)) return direct.toUpperCase();
  return (String(direct || record?.note || '').match(/\bRef[:\s]+([A-Z0-9_-]{4,40})(?![A-Z0-9_-])/i)?.[1] || '').toUpperCase();
}

export function findDuplicate(entry, records = []) {
  const amount = Math.round(Number(entry?.amount) * 100);
  const when = new Date(entry?.date || entry?.occurred_at || Date.now()).getTime();
  if (!Number.isFinite(amount) || amount <= 0 || !Number.isFinite(when)) return null;
  const type = entry.type || entry.transaction_type || 'expense';
  const ref = refOf(entry);
  const compatible = row => {
    if (!row || (entry.id && row.id === entry.id) || (row.transaction_type || row.type) !== type) return false;
    if (entry.currency && row.currency && entry.currency !== row.currency) return false;
    if (entry.account_id && entry.account_id !== 'local' && row.account_id && row.account_id !== 'local'
      && row.account_id !== entry.account_id) return false;
    return type !== 'transfer' || (entry.transfer_to_account_id && row.transfer_to_account_id === entry.transfer_to_account_id);
  };
  // Within the same ledger direction and accounts a payment reference
  // still takes precedence over timestamps and merchant wording.
  if (ref) {
    const exact = records.find(row => compatible(row) && refOf(row) === ref);
    if (exact) return exact;
  }
  return records.find(row => {
    if (!compatible(row) || Math.round(Number(row.amount) * 100) !== amount) return false;
    if (ref && refOf(row)) return false;
    const time = new Date(row.occurred_at || row.date).getTime();
    return Number.isFinite(time) && Math.abs(time - when) <= DAY && sameMerchant(entry.merchant, row.merchant);
  }) || null;
}
