import { findDuplicate, refOf } from './duplicates';

/*
 * "While you were away" → Not logged (owner, 2026-12-14): the person chooses what a failed phone automation was before
 * it is logged. An expense or income goes to one account; a transfer moves money between two different accounts of
 * theirs in the same currency (the same rule as Add transaction and card payments). The item's own source and
 * reference are kept so the record still reads as automatic and duplicates are still caught.
 */
export const INBOX_LOG_TYPES = ['expense', 'income', 'transfer'];

const CURRENCY_MISMATCH = 'Transfers move money between accounts in the same currency. For another currency, record an expense from one account and an income in the other.';

/**
 * Returns `{ type, payload }` ready for createTransaction, or `{ error }` (an English message for tr()) when the choice
 * cannot be logged. `categoryFor(merchant)` picks an expense category.
 */
export function inboxLogPayload(item, choice, accounts = [], { base = 'PHP', categoryFor = () => 'Other', note = '' } = {}) {
  const { account_id, amount, merchant, transaction_type, transfer_to_account_id } = choice || {};
  const type = INBOX_LOG_TYPES.includes(transaction_type) ? transaction_type
    : item?.transaction_type === 'income' ? 'income' : 'expense';
  const account = accounts.find(a => a.id === account_id);
  const occurred_at = item?.occurred_at || new Date().toISOString();
  const shared = { merchant, amount, transaction_type: type, account_id, occurred_at, note,
    source: item?.source, external_reference: item?.external_reference || undefined };
  if (type !== 'transfer') {
    return { type, payload: { ...shared, currency: item?.currency || account?.currency || base,
      category: type === 'income' ? 'Income' : categoryFor(merchant) } };
  }
  const destination = accounts.find(a => a.id === transfer_to_account_id && a.id !== account_id);
  if (!account || !destination) return { error: 'Could not log this payment. Please try again.' };
  const currency = account.currency || 'PHP';
  if ((destination.currency || 'PHP') !== currency || (item?.currency && item.currency !== currency)) return { error: CURRENCY_MISMATCH };
  return { type, payload: { ...shared, currency, category: 'Transfer', transfer_to_account_id: destination.id } };
}

// Only an exact reference may resolve an item against an existing row
// without review. A declined fuzzy match must leave the inbox untouched.
export async function reviewInboxMatch(payload, records, confirmNew) {
  const existing = findDuplicate(payload, records);
  if (!existing) return { existing: null };
  const ref = refOf(payload);
  if (ref && ref === refOf(existing)) return { existing };
  return await confirmNew(existing) ? { existing: null } : { cancelled: true };
}
