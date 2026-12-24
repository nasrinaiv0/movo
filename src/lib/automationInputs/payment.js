// Pure input and account matching rules shared by the logging API and local previews.
const { holdsName, accountsForBank } = require('./banks');
function cleanText(value, max) { return typeof value === 'string' ? value.replace(/[\p{Cc}<>]/gu, '').trim().slice(0, max) : ''; }
// Preserve cents and supported currency formats without joining unrelated
// digits ("10 and 20", an account suffix or a second payment) into one amount.
function amountValue(value) {
  let amount = value;
  if (typeof value === 'string') {
    const match = value.trim().match(/^(?:₱|€|£|₹|\$|US\$|PHP\.?|USD|EUR|GBP|JPY|CNY|INR|P)?\s*(\d[\d.,]*)\s*(?:PHP|USD|EUR|GBP|JPY|CNY|INR|pesos?)?$/i);
    if (!match) return 0;
    const raw = match[1];
    if (/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(raw)) amount = Number(raw.replace(/,/g, ''));
    else if (/^(?:\d+|\d{1,3}(?:\.\d{3})+),\d{1,2}$/.test(raw)) amount = Number(raw.replace(/\./g, '').replace(',', '.'));
    else return 0;
  }
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  const rounded = Math.round(amount * 100) / 100;
  return rounded < 1e9 ? rounded : 0;
}

// Matches a Wallet card / spoken account name to one of the person's accounts. Names usually follow the bank
// ("BPI" for both the BPI card and the BPI savings account), so when a name fits several accounts of one bank the
// payment goes to that bank's bank account. Still ambiguous -> null (the device's default account, if any, is used).
// "GoTyme Debit" -> "GoTyme Bank": a distinctive word (not one of these) names the bank.
const GENERIC = new Set(['bank', 'card', 'debit', 'credit', 'visa', 'mastercard', 'account', 'wallet', 'savings', 'checking', 'prepaid', 'amex', 'mobile', 'online', 'digital', 'app', 'philippines']);
function accountFor(accounts, hint) {
  const normalized = cleanText(hint, 100).toLowerCase();
  if (!normalized) return accounts.length === 1 ? accounts[0] : null;
  const pick = (list) => {
    if (list.length === 1) return list[0];
    if (!list.length) return undefined;
    const banks = list.filter((a) => a.account_type === 'bank');
    return banks.length === 1 ? banks[0] : null;
  };
  const { same, list } = accountsForBank(accounts, normalized);
  const lower = (value) => String(value || '').trim().toLowerCase();
  const fits = (value) => holdsName(normalized, value) || holdsName(value, normalized, true);
  const words = normalized.split(/[^\p{L}\p{N}]+/u).filter((w) => w.length >= 3 && !GENERIC.has(w));
  const wordsOf = (a) => lower(`${a.name || ''} ${a.institution_name || ''}`).split(/[^\p{L}\p{N}]+/u);
  const steps = [
    (a) => lower(a.name) === normalized,
    (a) => fits(lower(a.name)),
    (a) => fits(lower(a.institution_name)),
    (a) => wordsOf(a).some((w) => words.includes(w)),
    () => same,
  ];
  for (const step of steps) {
    const found = pick(list.filter(step));
    if (found !== undefined) return found;
  }
  return null;
}

// Public recipe names and installed shortcuts must share the same stored
// channels, including for duplicate detection and account history.
function automationSource(source) {
  if (source === 'wallet_payment') return 'applepay';
  if (source === 'voice_shortcut') return 'siri_shortcut';
  return source;
}

module.exports = { cleanText, amountValue, accountFor, automationSource };
