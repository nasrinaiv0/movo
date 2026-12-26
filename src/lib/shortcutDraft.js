import { minor } from '../companion/units';
import { dayKey } from './format';
import { KNOWN_CURRENCIES } from './fx';
import { categoryId, guessCategory, NEEDS_REVIEW } from './categories';
import { parseMessage } from './automationInputs/messageText';
import { spokenEntry } from '../companion/voice/spoken';
import { cleanText } from './automationInputs/payment';
import { bankOf } from './automationInputs/banks';
import { t as tr } from './i18n';

const field = (value, limit) => typeof value === 'string' && value.length <= limit ? cleanText(value, limit) : '';
const normalize = value => String(value || '').trim().replace(/\s+/g, ' ').toLowerCase();
const invalid = { ok: false };
const ALERTS = ['notifications', 'wallet', 'applepay-alerts', 'sms'];

// Both the native bridge and the on-device tester pass untrusted input here.
// Project only the fields a review needs. No URL, credential, owner ID, raw
// alert, receipt or instructions to automatically save can enter the form.
export function readShortcutDraft(request, now = new Date()) {
  const kind = request?.kind;
  let parsed;
  let source = 'siri_shortcut';
  if (kind === 'voice') {
    if (typeof request.text !== 'string' || request.text.length > 300) return invalid;
    parsed = spokenEntry(request.text, now);
  } else if (ALERTS.includes(kind)) {
    if (typeof request.text !== 'string' || request.text.length > 600) return invalid;
    if (kind === 'applepay-alerts' && !/\b(?:apple\s+pay|wallet payment)\b/i.test(request.text)) return invalid;
    const app = field(request.app, 60);
    if (kind !== 'wallet' && /^(?:apple\s+)?wallet$/i.test(app)) return invalid;
    parsed = parseMessage(request.text, { app: kind === 'wallet' ? 'Wallet' : app, now });
    source = kind === 'sms' ? 'bank' : 'notification';
  } else if (['expense', 'income', 'transfer', 'applepay'].includes(kind)) {
    const raw = typeof request.amount === 'number' ? String(request.amount) : typeof request.amount === 'string' ? request.amount.trim() : '';
    if (!/^\d{1,8}(?:\.\d{1,2})?$/.test(raw)) return invalid;
    const from = field(request.from, 100);
    const to = field(request.to, 100);
    const transfer = kind === 'transfer';
    if (transfer && (!from || !to || normalize(from) === normalize(to))) return invalid;
    const currency = typeof request.currency === 'string' ? request.currency.trim().toUpperCase() : '';
    if (request.currency != null && !KNOWN_CURRENCIES.includes(currency)) return invalid;
    const occurredAt = request.occurredAt ?? now.toISOString();
    // Native Shortcuts supplies UTC. Reject invalid dates that Date.parse would silently roll into next month.
    if (typeof occurredAt !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(occurredAt)
      || !Number.isFinite(Date.parse(occurredAt)) || new Date(occurredAt).toISOString().slice(0, 19) !== occurredAt.slice(0, 19)) return invalid;
    if (kind === 'applepay') source = 'applepay';
    parsed = {
      ok: true, type: kind === 'applepay' ? 'expense' : kind, amount: Number(raw),
      merchant: transfer ? tr('Transfer') : field(request.merchant, 160),
      accountHint: transfer ? from : field(request.account, 100), toHint: transfer ? to : '',
      currency, occurredAt,
      ...(['income','expense'].includes(kind) && (request.note || request.category) ? {
        note: field(request.note,250), category: categoryId(field(request.category,50)) || '',
      } : {}),
    };
  } else return invalid;

  if (!parsed.ok || !parsed.merchant || !(parsed.amount > 0 && parsed.amount < 100000000)) return invalid;
  if (parsed.currency) {
    try { minor(parsed.amount,parsed.currency); } catch { return invalid; }
  }
  const date = Date.parse(parsed.occurredAt);
  if (!Number.isFinite(date) || date > now.getTime() + 86400000 || date < now.getTime() - 366 * 86400000) return invalid;
  return {
    ok: true, source, type: parsed.type, amount: parsed.amount, currency: parsed.currency || '',
    merchant: parsed.type === 'transfer' ? tr('Transfer') : parsed.merchant,
    accountHint: parsed.accountHint || '', toHint: parsed.toHint || '',
    ...(kind === 'voice' || parsed.note || parsed.category ? { note:parsed.note||'', category:parsed.category||'' } : {}),
    occurredAt: parsed.occurredAt, ref: parsed.reference || '', transferCategory: parsed.transfer === true,
  };
}

export function shortcutAccounts(accounts, currency) {
  return accounts.filter(a => a.id && !a.is_archived && (!currency || a.currency === currency));
}

// The draft is editable. Keep ambiguous account names unselected. In particular,
// never use a default card to fill either end of an own-account transfer.
function uniqueAccount(accounts, hint) {
  const name = normalize(hint);
  if (!name) return accounts.length === 1 ? accounts[0] : null;
  const exact = accounts.filter(a => normalize(a.name) === name);
  if (exact.length) return exact.length === 1 ? exact[0] : null;
  const last4 = name.match(/(?:^|\s|[*•])(\d{4})$/)?.[1];
  const candidates = last4
    ? accounts.filter(a => String(a.mask || '').endsWith(last4))
    : accounts.filter(a => normalize(a.institution_name) === name || (bankOf(name) && bankOf(a.institution_name) === bankOf(name)));
  return candidates.length === 1 ? candidates[0] : null;
}

export function shortcutForm(draft, accounts, { memory, categorySuggestions, autoCategory = true } = {}) {
  const choices = shortcutAccounts(accounts, draft.currency);
  const from = uniqueAccount(choices, draft.accountHint);
  const to = draft.type === 'transfer' ? uniqueAccount(choices, draft.toHint) : null;
  const date = new Date(draft.occurredAt);
  const category = draft.transferCategory ? 'transfer'
    : draft.category || (autoCategory && draft.type === 'expense' ? guessCategory(draft.merchant, { memory, categorySuggestions }) : NEEDS_REVIEW);
  return {
    transaction_type: draft.type, merchant: draft.merchant, amount: String(draft.amount), category,
    account_id: from?.id || '',
    transfer_to_account_id: to && to.id !== from?.id && (!from || to.currency === from.currency) ? to.id : '',
    occurred_at: dayKey(date), time: date.toTimeString().slice(0, 8), note: draft.note || '', source: draft.source, ref: draft.ref,
    payment_reference: '', receipt_note: '', receipt_path: '', receipt_path_to_delete: '', receipt_file: null,
  };
}

export function validShortcutAccounts(form, accounts, currency) {
  const choices = shortcutAccounts(accounts, currency);
  const from = choices.find(a => a.id === form.account_id);
  if (!from) return false;
  if (form.amount != null) {
    try { if (minor(form.amount,from.currency) <= 0) return false; } catch { return false; }
  }
  if (form.transaction_type !== 'transfer') return ['expense','income'].includes(form.transaction_type);
  return choices.some(a => a.id === form.transfer_to_account_id && a.id !== from.id && a.currency === from.currency);
}
