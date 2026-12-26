import { monthKey, getFormatLocale } from './format';
import { isNativeApp } from './platform';
import { limitName } from './spendingLimits';
import { categoryId } from './categories';
import { nativeNotifyPermission, requestNativeNotify, showNativeNotification } from './native';

/*
 * System notices built on this device from the person's own records (nothing is invented):
 * renewals due, limits reached, the monthly report, weekly money tips, sign-ins on new devices and MOVO release notes.
 * Each notice names the preference that controls it (`cat`), so the Notification Categories switches really work.
 */
export const APP_UPDATES = [
  { id: 'upd-2026-10-30-chatlog', at: '2026-10-30T09:00:00+08:00', title: 'NasrinAI Update', body: 'Log expenses by chatting: type “Grab 250” and NasrinAI saves it for you.' },
  { id: 'upd-2026-10-30-subs', at: '2026-10-30T08:00:00+08:00', title: 'NasrinAI Update', body: 'New: track subscriptions and see every renewal before it charges.' },
];

const DAY = 86400000;
const LIMIT_BODIES = {
  daily: { over: '{name} is over its daily limit: {spent} of {limit}.', warn: '{name} has used {percent}% of its daily limit.' },
  weekly: { over: '{name} is over its weekly limit: {spent} of {limit}.', warn: '{name} has used {percent}% of its weekly limit.' },
  monthly: { over: '{name} is over its monthly limit: {spent} of {limit}.', warn: '{name} has used {percent}% of its monthly limit.' },
  yearly: { over: '{name} is over its yearly limit: {spent} of {limit}.', warn: '{name} has used {percent}% of its yearly limit.' },
};
const startOfWeek = (d) => { const x = new Date(d); x.setHours(9, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };

/** A notice's message variables, with the ones it lists in `trVars` (built-in names) translated by `tr`. */
export const noticeVars = (notice, tr) => (Array.isArray(notice?.trVars) && notice.vars
  ? { ...notice.vars, ...Object.fromEntries(notice.trVars.filter(k => notice.vars[k] != null).map(k => [k, tr(String(notice.vars[k]))])) }
  : notice?.vars);

// Hide the whole financial body, including translated digits and user-defined names.
// Keep security notices, updates without amounts (`plain`) and the alert title available.
export function notificationBody(notice, tr, visible) {
  return visible || notice.cat === 'catAccount' || notice.plain === true ? tr(notice.body, noticeVars(notice, tr)) : '••••••';
}

export function buildSystemNotices({ txs = [], now = new Date(), subs = null, budgets = [], spendingLimits = [], bills = [], billOccurrences = [], tips = [], devices = [], deviceId = '', fmt = (n) => String(n) }) {
  const out = [];
  // Renewals due today or tomorrow.
  (subs?.upcoming || []).forEach(s => {
    const days = Math.round((Date.parse(`${s.next}T00:00:00`) - new Date(now).setHours(0, 0, 0, 0)) / DAY);
    if (days < 0 || days > 1) return;
    out.push({ id: `renew-${s.id}-${s.next}`, kind: 'System', cat: 'catTransactions', icon: 'calendar', tone: 'violet', at: new Date(new Date(now).setHours(8, 0, 0, 0)).toISOString(), title: 'Renewal due', body: days === 0 ? '{name} renews today: {amount}.' : '{name} renews tomorrow: {amount}.', vars: { name: s.name, amount: fmt(Number(s.amount) || 0, s.currency) } });
  });
  // Account, merchant and category limits alert when their threshold is reached in the current day, week, month or
  // year. The id carries the period, so each new period can alert again.
  const limitMonth = new Date(now).toISOString().slice(0, 7);
  (spendingLimits || []).forEach(limit => {
    if (!['warn', 'over'].includes(limit.level)) return;
    const period = LIMIT_BODIES[limit.period] ? limit.period : 'monthly';
    const name = limitName(limit) || (limit.scope === 'account' ? 'Account' : limit.scope === 'category' ? 'Category' : 'Merchant');
    out.push({
      id: period === 'monthly' ? `spending-limit-${limit.id}-${limitMonth}-${limit.level}` : `spending-limit-${limit.id}-${limit.periodKey || limitMonth}-${limit.level}`,
      kind: 'System', cat: 'catTransactions', icon: 'target', tone: limit.level === 'over' ? 'red' : 'orange',
      at: new Date(now).toISOString(),
      title: limit.level === 'over' ? 'Spending limit exceeded' : 'Spending limit almost reached',
      body: LIMIT_BODIES[period][limit.level],
      vars: { name, spent: fmt(limit.spent, limit.currency), limit: fmt(limit.monthly_limit, limit.currency), percent: limit.percent },
      // A built-in category name is shown in the reader's language; account, merchant and typed names stay as written.
      ...(limit.scope === 'category' && categoryId(limit.category) ? { trVars: ['name'] } : {}),
    });
  });

  // Bill reminders use the owner's configured reminder_days and generated occurrences.
  // A paid/cancelled occurrence never produces a reminder; ids are stable per bill/date/day.
  const billById = new Map((bills || []).map(b => [b.id, b]));
  const today = new Date(now); today.setHours(0, 0, 0, 0);
  (billOccurrences || []).forEach(o => {
    const bill = billById.get(o.bill_id);
    if (!bill || bill.status !== 'active' || o.status === 'paid' || o.status === 'cancelled') return;
    const due = new Date(String(o.due_date || '').slice(0, 10) + 'T00:00:00');
    if (Number.isNaN(due.getTime())) return;
    const days = Math.round((due.getTime() - today.getTime()) / DAY);
    const configured = Array.isArray(bill.reminder_days) ? bill.reminder_days.map(Number) : [3, 1, 0];
    if (!configured.includes(days) || days < 0 || days > 30) return;
    const amount = Number(o.actual_amount ?? o.expected_amount ?? bill.amount) + Number(o.late_fee || 0);
    out.push({
      id: `bill-${bill.id}-${String(o.due_date).slice(0, 10)}-${days}`,
      kind: 'System', cat: 'catTransactions', icon: 'calendar', tone: 'orange',
      at: new Date(new Date(now).setHours(8, 0, 0, 0)).toISOString(),
      title: days === 0 ? 'Bill due today' : days === 1 ? 'Bill due tomorrow' : 'Bill due soon',
      body: days === 0 ? '{name} is due today: {amount}.' : days === 1 ? '{name} is due tomorrow: {amount}.' : '{name} is due in {days} days: {amount}.',
      vars: { name: bill.name, amount: fmt(Number.isFinite(amount) ? amount : 0, bill.currency), days },
    });
  });
  // Limits reached this month.
  budgets.filter(b => b.level === 'over').forEach(b => {
    out.push({ id: `limit-${b.category}-${monthKey(now)}`, kind: 'System', cat: 'catTransactions', icon: 'target', tone: 'red', at: new Date(new Date(now).setHours(9, 0, 0, 0)).toISOString(), title: 'Limit reached', body: 'Your {category} limit is used up ({pct}).', vars: { category: b.category, pct: `${b.percent}%` } });
  });
  // Monthly report for last month, once it has records.
  const first = new Date(now.getFullYear(), now.getMonth(), 1, 8);
  const prev = new Date(now.getFullYear(), now.getMonth() - 1, 15);
  const last = txs.filter(t => monthKey(t.date) === monthKey(prev));
  if (last.length) {
    const spent = last.filter(t => t.type === 'expense').reduce((s, t) => s + (Number(t.amount) || 0), 0);
    const earned = last.filter(t => t.type === 'income').reduce((s, t) => s + (Number(t.amount) || 0), 0);
    out.push({ id: `report-${monthKey(prev)}`, kind: 'System', cat: 'catReports', icon: 'chart', tone: 'teal', at: first.toISOString(), title: 'Monthly Summary Ready', body: '{month}: you spent {spent} and earned {earned}.', vars: { month: prev.toLocaleDateString(getFormatLocale(), { month: 'long', year: 'numeric' }), spent: fmt(spent), earned: fmt(earned) } });
  }
  // One money tip a week, from the person's own numbers.
  const tip = tips[0];
  if (tip && txs.length) {
    const week = startOfWeek(now);
    out.push({ id: `tip-${week.toISOString().slice(0, 10)}`, kind: 'System', cat: 'catPromo', icon: 'spark', tone: 'green', at: week.toISOString(), title: 'Money tip', body: tip.key, vars: { ...(tip.vars || {}), ...Object.fromEntries(Object.entries(tip.money || {}).map(([k, v]) => [k, fmt(v)])) }, category: tip.category });
  }
  // Sign-ins on other devices (the list comes from active provider sessions).
  devices.filter(d => d && d.id !== deviceId).slice(-10).forEach(d => {
    out.push({ id: `signin-${d.id}`, kind: 'Account', cat: 'catAccount', icon: 'shield', tone: 'orange', at: d.at, title: 'New sign-in', body: 'Your account was signed in on {device}.', vars: { device: d.label } });
  });
  APP_UPDATES.forEach(u => out.push({ ...u, kind: 'System', cat: 'catAi', icon: 'spark', tone: 'violet' }));
  return out;
}

/** True when `now` falls inside quiet hours (start/end "HH:MM", may wrap past midnight). */
export function isQuiet(now, start, end) {
  const m = (s) => { const [h, mm] = String(s || '').split(':').map(Number); return Number.isFinite(h) && Number.isFinite(mm) ? h * 60 + mm : null; };
  const a = m(start); const b = m(end); if (a === null || b === null || a === b) return false;
  const t = now.getHours() * 60 + now.getMinutes();
  return a < b ? t >= a && t < b : t >= a || t < b;
}

/** A short, non-identifying label for this device, e.g. "Safari on iPhone". */
export function deviceLabel(ua = typeof navigator !== 'undefined' ? navigator.userAgent : '') {
  const os = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' : /Mac OS X/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : /Linux/.test(ua) ? 'Linux' : 'a device';
  const br = /Edg\//.test(ua) ? 'Edge' : /CriOS|Chrome\//.test(ua) ? 'Chrome' : /FxiOS|Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'a browser';
  return `${br} on ${os}`;
}

export const pushSupported = () => isNativeApp() || (typeof window !== 'undefined' && 'Notification' in window);

/** Whether this device may show MOVO alerts now (iOS app: local notifications; web: the Notification API). */
export const pushGranted = () => (isNativeApp() ? nativeNotifyPermission() === 'granted' : typeof Notification !== 'undefined' && Notification.permission === 'granted');

/** Ask for system notification permission after the user enables device alerts. */
export async function enablePush() {
  if (isNativeApp()) return requestNativeNotify();
  if (!pushSupported()) return 'unsupported';
  return Notification.permission === 'granted' ? 'granted' : Notification.requestPermission();
}

/** Show a system notification (service worker when available, so it also works when installed to the Home Screen). */
export async function showSystemNotification(title, body, tag) {
  if (isNativeApp()) return showNativeNotification(title, body, tag);
  if (!pushSupported() || Notification.permission !== 'granted') return false;
  try {
    const reg = navigator.serviceWorker ? await navigator.serviceWorker.getRegistration() : null;
    if (reg?.active) await reg.showNotification(title, { body, tag, icon: '/icon-192.png', badge: '/icon-192.png' });
    else new Notification(title, { body, tag, icon: '/icon-192.png' }); // eslint-disable-line no-new
    return true;
  } catch { return false; }
}
