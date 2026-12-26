import { t as tr } from './i18n';

const DAY_MS = 86400000;
const CENT = 0.005;

/** Whole days from `today` to `date`, both YYYY-MM-DD, on noon UTC so time zones cannot shift a day. */
export function daysUntil(date, today) {
  const due = Date.parse(`${date}T12:00:00Z`);
  const now = Date.parse(`${today}T12:00:00Z`);
  if (!Number.isFinite(due) || !Number.isFinite(now)) return null;
  return Math.round((due - now) / DAY_MS);
}

/**
 * The chip beside a reminder's amount. `tone` drives colour only; the label
 * always says the same thing in words so colour is never the only signal.
 */
export function dueStatus(date, today) {
  const days = daysUntil(date, today);
  if (days === null) return null;
  if (days < 0) {
    const late = -days;
    return { tone: 'overdue', label: late === 1 ? tr('1 day overdue') : tr('{count} days overdue', { count: late }) };
  }
  if (days === 0) return { tone: 'today', label: tr('Due today') };
  if (days === 1) return { tone: 'soon', label: tr('Due tomorrow') };
  return { tone: days <= 3 ? 'soon' : 'later', label: tr('Due in {count} days', { count: days }) };
}

/**
 * True when a split asks more of a spending account than it holds. MOVO only
 * records payments, so this is advice, not a block: balances can be stale.
 */
export function exceedsBalance(account, amount) {
  if (!account) return false;
  const raw = account.balance;
  if (raw === null || raw === undefined || raw === '') return false;
  const balance = Number(raw);
  const value = Number(amount);
  return Number.isFinite(balance) && Number.isFinite(value) && value > balance + CENT;
}

/** What the bill still needs after the splits; never negative, rounded to cents. */
export function amountLeft(remaining, total) {
  const left = Math.round((Number(remaining) - Number(total)) * 100) / 100;
  return Number.isFinite(left) && left > CENT ? left : 0;
}
