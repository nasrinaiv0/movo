import { PRIMARY, categoryId, categoryOf } from './categories';
import { dayKey } from './format';

/*
 * Spending limits (Budgets → Limits): a cap on what one account, merchant or category may spend in a day, week
 * (Monday to Sunday), month or year. The amount is still stored as `monthly_limit` so limits saved before periods
 * existed keep working; a limit without `period` is monthly.
 *
 * Category limits store a stable category id ("food", "transport:ride_hailing") when the person picks one, or the
 * text they typed under Other. A compact category ("food", "other") covers every group and subcategory under it; a
 * typed category matches records saved with the same custom text (case, accents and punctuation ignored).
 */
export const LIMIT_PERIODS = ['daily', 'weekly', 'monthly', 'yearly'];
export const LIMIT_SCOPES = ['account', 'merchant', 'category'];
export const limitPeriod = value => (LIMIT_PERIODS.includes(value) ? value : 'monthly');
const limitScope = value => (LIMIT_SCOPES.includes(value) ? value : 'merchant');
const PRIMARY_IDS = new Set(PRIMARY.map(p => p.id));

/** Lower-case, accent-free text with punctuation removed; letters and digits of every script are kept. */
const normalizeMerchant = value => String(value || '')
  .normalize('NFKD').replace(/[̀-ͯ]/g, '').normalize('NFKC')
  .toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();

const addDays = (key, days) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
};

/** First and last day (yyyy-mm-dd, device time zone) of the period that contains `now`, and a key for alerts. */
export function periodRange(period, now = new Date()) {
  const today = dayKey(now);
  switch (limitPeriod(period)) {
    case 'daily': return { start: today, end: today, key: today };
    case 'weekly': {
      const [y, m, d] = today.split('-').map(Number);
      const start = addDays(today, -((new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7)); // weeks start on Monday
      return { start, end: addDays(start, 6), key: `${start}-week` };
    }
    case 'yearly': return { start: `${today.slice(0, 4)}-01-01`, end: `${today.slice(0, 4)}-12-31`, key: today.slice(0, 4) };
    default: return { start: `${today.slice(0, 7)}-01`, end: `${today.slice(0, 7)}-31`, key: today.slice(0, 7) };
  }
}

/** Whether a record's category falls under a limit's category (a category id, or text typed under Other). */
export function categoryMatches(limitCategory, txCategory) {
  const wanted = String(limitCategory || '').trim();
  if (!wanted) return false;
  const id = categoryId(wanted);
  const tx = categoryOf(txCategory);
  if (!id) {
    const key = normalizeMerchant(wanted);
    return tx.custom && (key ? normalizeMerchant(tx.label) === key : tx.label === wanted);
  }
  if (id.includes(':')) return tx.id === id;
  if (PRIMARY_IDS.has(id)) return tx.primary === id;
  return tx.group === id;
}

/** The English name of a limit's category: the compact category, group or subcategory label, or the typed text. */
export function limitCategoryName(value) {
  const c = categoryOf(value);
  if (c.custom) return String(value).trim();
  return PRIMARY_IDS.has(c.id) ? c.label : (c.subLabel || c.groupLabel || c.label);
}

/** The name a limit goes by in lists and alerts. */
export function limitName(limit = {}) {
  if (limit.scope === 'account') return limit.account_name || '';
  if (limit.scope === 'category') return limitCategoryName(limit.category);
  return limit.merchant || '';
}

/**
 * Progress for each limit over its current period. `periodTransactions` (this month's records) is kept for older
 * callers; pass `{ transactions, now }` so daily, weekly and yearly limits see their own range. Amounts are expected
 * in the base currency already.
 */
export function spendingLimitProgress(limits = [], periodTransactions = [], accounts = [], { transactions, now = new Date() } = {}) {
  const accountNames = new Map((accounts || []).map(a => [a.id, a.name]));
  const days = new Map();
  const dayOf = tx => { if (!days.has(tx)) days.set(tx, dayKey(tx.date)); return days.get(tx); };
  return (limits || []).map(limit => {
    const scope = limitScope(limit.scope);
    const period = limitPeriod(limit.period);
    const range = periodRange(period, now);
    const source = transactions
      ? transactions.filter(tx => { const k = dayOf(tx); return k >= range.start && k <= range.end; })
      : (periodTransactions || []);
    const merchantKey = normalizeMerchant(limit.merchant);
    const accountId = limit.account_id || '';
    const spent = source.filter(tx => {
      if (tx.type !== 'expense') return false;
      if (scope === 'account') return String(tx.account_id || tx.accountId || '') === String(accountId);
      if (scope === 'category') return categoryMatches(limit.category, tx.categoryId || tx.category);
      return !!merchantKey && normalizeMerchant(tx.merchant) === merchantKey;
    }).reduce((sum, tx) => sum + Math.max(0, Number(tx.amount) || 0), 0);
    const cap = Math.max(0, Number(limit.monthly_limit) || 0);
    const percent = cap > 0 ? Math.min(999, Math.round((spent / cap) * 100)) : 0;
    return {
      ...limit,
      scope,
      period,
      periodKey: range.key,
      account_name: accountNames.get(accountId) || limit.account_name || '',
      spent,
      left: cap - spent,
      percent,
      level: percent >= 100 ? 'over' : percent >= Math.max(1, Number(limit.alert_percent) || 80) ? 'warn' : 'ok',
    };
  });
}

export { normalizeMerchant };
