import { writeHybridFinance } from './hybridFinanceWriter';
import { supabase } from './supabaseClient';
import { removeAllAccountQr } from './accountQrStorage';
import { fetchAllRows } from './supabasePagination';
import { TRANSACTION_SOURCES } from './transactionSources';
import { apiUrl, appOrigin, isNativeApp, nativePlatform } from './platform';
import { getNativeAuthCallback, openAuthBrowser } from './native';
import { cachedList } from './offlineReadCache';
import { positiveMoney } from './moneyMath';

const requireClient = () => {
  if (!supabase) throw new Error('MOVO cloud storage is not configured. Add the MOVO Supabase URL and publishable key.');
  return supabase;
};
/** PostgREST / Postgres "relation does not exist" errors. */
export const isMissingTable = (e) => ['PGRST205', 'PGRST204', '42P01'].includes(e?.code) || e?.status === 404;
const unwrap = ({ data, error }) => { if (error) throw error; return data; };

export async function getCurrentSession() {
  return unwrap(await requireClient().auth.getSession())?.session ?? null;
}
// Sign-in is passwordless: a one-time code sent by email (new and returning people alike), or Google / Apple.
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export async function sendEmailCode(email) {
  const address = String(email || '').trim();
  if (!EMAIL_RE.test(address) || address.length > 254) throw new Error('invalid_email');
  // Typed OTP stays in-app on every platform. If a provider/template sends a
  // sign-in link instead, Android must return to its installed package and
  // exchange the PKCE code rather than opening a separate website session.
  // Preserve the existing iOS and browser behavior.
  const emailRedirectTo = nativePlatform() === 'android'
    ? await getNativeAuthCallback()
    : (typeof window !== 'undefined' ? appOrigin() : undefined);
  return unwrap(await requireClient().auth.signInWithOtp({ email: address, options: { shouldCreateUser: true, ...(emailRedirectTo ? { emailRedirectTo } : {}) } }));
}
export async function verifyEmailCode(email, code) {
  const token = String(code || '').replace(/\s+/g, '');
  if (!/^\d{6,10}$/.test(token)) throw new Error('invalid_code');
  return unwrap(await requireClient().auth.verifyOtp({ email: String(email || '').trim(), token, type: 'email' }));
}
/**
 * Whether MOVO's sign-in service has this provider switched on (the public /auth/v1/settings list). Without this
 * check a disabled provider opens a raw error page in the browser instead of MOVO's own message. An unknown answer
 * (offline, slow or unexpected reply) counts as on, so a network blip never blocks sign-in.
 */
export async function oauthProviderEnabled(provider, { fetchImpl = globalThis.fetch, timeoutMs = 4000 } = {}) {
  const url = process.env.REACT_APP_SUPABASE_URL; const key = process.env.REACT_APP_SUPABASE_ANON_KEY;
  if (!url || !key || typeof fetchImpl !== 'function') return true;
  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const response = await fetchImpl(`${String(url).replace(/\/+$/, '')}/auth/v1/settings`, { headers: { apikey: key }, signal: controller?.signal });
    if (!response?.ok) return true;
    const settings = await response.json();
    return settings?.external?.[provider] !== false;
  } catch {
    return true;
  } finally {
    if (timer) clearTimeout(timer);
  }
}
async function signInWithProvider(provider, queryParams) {
  const client = requireClient();
  if (!(await oauthProviderEnabled(provider))) throw Object.assign(new Error('provider_not_enabled'), { code: 'oauth_provider_not_supported' });
  if (isNativeApp()) {
    // iOS and Android open the provider in the system browser; the redirect is
    // package-specific on Android so the PKCE verifier stays in the initiating
    // app's own Keystore. finishOAuth() exchanges the one-time code.
    const redirectTo = await getNativeAuthCallback();
    const data = unwrap(await client.auth.signInWithOAuth({ provider, options: { redirectTo, skipBrowserRedirect: true, ...(queryParams ? { queryParams } : {}) } }));
    if (!data?.url) throw new Error('oauth_url_missing');
    await openAuthBrowser(data.url);
    return data;
  }
  const redirectTo = typeof window !== 'undefined' ? window.location.origin : undefined;
  return unwrap(await client.auth.signInWithOAuth({ provider, options: { ...(redirectTo ? { redirectTo } : {}), ...(queryParams ? { queryParams } : {}) } }));
}
/** Native apps: exchange the PKCE code from Google, Apple or an email sign-in link. */
export async function finishOAuth(code) {
  if (!code) throw new Error('oauth_code_missing');
  return unwrap(await requireClient().auth.exchangeCodeForSession(code));
}
export async function signInWithGoogle() { return signInWithProvider('google', { prompt: 'select_account' }); }
export async function signInWithApple() { return signInWithProvider('apple'); }
/**
 * Log out. The server revokes the session when it can be reached. Offline (or on a server error) the session is still
 * removed from this device, so logging out never depends on the network; the result then says `{ localOnly: true }`.
 * Throws only when this device is still signed in afterwards.
 */
export async function signOut({ scope = 'local' } = {}) {
  if (!['local', 'global'].includes(scope)) throw Error('invalid_sign_out_scope');
  const auth = requireClient().auth;
  const attempt = async options => { try { return (await auth.signOut(options))?.error || null; } catch (cause) { return cause || new Error('sign_out_failed'); } };
  const error = await attempt({ scope });
  if (!error) return { localOnly: false };
  // Do not retry against a session which may already have been replaced.
  if (scope === 'global') throw error;
  let stillSignedIn = true;
  try { const result = await auth.getSession(); stillSignedIn = !!result?.error || result?.data?.session !== null; } catch { stillSignedIn = true; }
  if (stillSignedIn) throw error;
  return { localOnly: true };
}
/** Revoke refresh tokens for every other session without logging out this device. */
export async function revokeOtherSessions() { return unwrap(await requireClient().auth.signOut({ scope: 'others' })); }

// A record created on this device carries its own UUID, so a save that times out but still reaches the cloud is
// recognised by the offline sync as the same record instead of becoming a duplicate.
const CLIENT_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const clientId = id => (typeof id === 'string' && CLIENT_UUID.test(id) ? { id } : {});
export async function listAccounts({ownerId} = {}) {
  // Stable full pagination is required for accurate offline reconciliation.
  return fetchAllRows(() => {
    const query = requireClient().from('financial_accounts')
    .select('id,name,account_type,institution_name,currency,opening_balance,is_archived,display_order,created_at,updated_at', {count:'exact'})
    .order('display_order', { ascending: true }).order('created_at', { ascending: true }).order('id', { ascending: true });
    return ownerId ? query.eq('user_id', ownerId) : query;
  });
}
export async function createAccount(account, userId) {
  if (!userId) throw new Error('A signed-in user is required.');
  const name = typeof account?.name === 'string' ? account.name.trim() : '';
  const openingBalance = Number(account?.opening_balance ?? 0);
  if (!name || name.length > 100) throw new Error('Account name must be between 1 and 100 characters.');
  if (!Number.isFinite(openingBalance) || Math.abs(openingBalance) >= 1e17) throw new Error('Enter a valid opening balance.');
  const allowedTypes = ['bank', 'card', 'e_wallet', 'cash', 'investment', 'other'];
  const accountType = allowedTypes.includes(account.account_type) ? account.account_type : 'other';
  const payload = {
    ...clientId(account?.id), user_id: userId, name, account_type: accountType,
    institution_name: typeof account.institution_name === 'string' ? account.institution_name.trim().slice(0, 100) || null : null,
    currency: /^[A-Z]{3}$/.test(account.currency || 'PHP') ? (account.currency || 'PHP') : 'PHP',
    opening_balance: Math.round(openingBalance * 100) / 100,
  };
  const recordId = payload.id || globalThis.crypto.randomUUID();
  return writeHybridFinance({group:'financial_accounts',kind:'create',recordId,payload,ownerId:userId});
}
/** Fetch the complete owner-scoped ledger; never truncate balance inputs. */
export async function listTransactions({ from, to, accountId, ownerId } = {}) {
  return fetchAllRows(() => {
    let query = requireClient().from('transactions')
      .select('id,account_id,transfer_to_account_id,transaction_type,amount,currency,merchant,category,note,occurred_at,source,external_reference,is_pending,created_at,updated_at,payment_reference,receipt_note,receipt_path,schedule_id', {count:'exact'})
      .order('occurred_at', { ascending: false }).order('id', { ascending: false });
    if (ownerId) query = query.eq('user_id', ownerId);
    if (from) query = query.gte('occurred_at', from);
    if (to) query = query.lt('occurred_at', to);
    if (accountId) query = query.eq('account_id', accountId);
    return query;
  });
}
export async function createTransaction(transaction, userId, { onLocal, scheduledLog } = {}) {
  if (!userId) throw new Error('A signed-in user is required.');
  const amount = positiveMoney(transaction?.amount);
  const merchant = typeof transaction?.merchant === 'string' ? transaction.merchant.trim() : '';
  const type = transaction?.transaction_type;
  if (!Number.isFinite(amount)) throw new Error('Transaction amount must be greater than zero.');
  if (!merchant || merchant.length > 160) throw new Error('Description must be between 1 and 160 characters.');
  if (!['income', 'expense', 'transfer'].includes(type)) throw new Error('Choose a valid transaction type.');
  if (!transaction.account_id) throw new Error('Choose an account for this transaction.');
  if (type === 'transfer' && (!transaction.transfer_to_account_id || transaction.transfer_to_account_id === transaction.account_id)) throw new Error('Transfers need two different accounts.');
  if (type !== 'transfer' && transaction.transfer_to_account_id) throw new Error('Only transfers can have a destination account.');
  const currency = /^[A-Z]{3}$/.test(transaction.currency || 'PHP') ? (transaction.currency || 'PHP') : 'PHP';
  const occurredAt = transaction.occurred_at || new Date().toISOString();
  if (Number.isNaN(Date.parse(occurredAt))) throw new Error('Enter a valid transaction date.');
  const payload = {
    ...clientId(transaction?.id), user_id: userId, account_id: transaction.account_id, ...(transaction.schedule_id ? { schedule_id: transaction.schedule_id } : {}),
    transfer_to_account_id: type === 'transfer' ? transaction.transfer_to_account_id : null,
    transaction_type: type, amount, currency, merchant,
    category: typeof transaction.category === 'string' ? transaction.category.trim().slice(0, 60) || 'Other' : 'Other',
    note: typeof transaction.note === 'string' ? transaction.note.trim().slice(0, 1000) || null : null,
    occurred_at: occurredAt,
    source: TRANSACTION_SOURCES.includes(transaction.source) ? transaction.source : 'manual',
    external_reference: typeof transaction.external_reference === 'string' ? transaction.external_reference.slice(0, 200) || null : null,
    payment_reference: typeof transaction.payment_reference === 'string' ? transaction.payment_reference.trim().slice(0, 120) || null : null,
    receipt_note: typeof transaction.receipt_note === 'string' ? transaction.receipt_note.trim().slice(0, 500) || null : null,
    receipt_path: typeof transaction.receipt_path === 'string' ? transaction.receipt_path.slice(0, 500) || null : null,
  };
  const recordId = payload.id || globalThis.crypto.randomUUID();
  return writeHybridFinance({group:'transactions',kind:'create',recordId,payload,ownerId:userId,onLocal,scheduledLog});
}
export async function deleteTransaction(transactionId) {
  if (typeof transactionId !== 'string' || !transactionId) throw new Error('A transaction ID is required.');
  return writeHybridFinance({group:'transactions',kind:'delete',recordId:transactionId,payload:null});
}
export function watchAuth(callback) {
  return requireClient().auth.onAuthStateChange((_event, session) => callback(session));
}

export async function updateTransaction(transactionId, transaction, { onLocal } = {}) {
  if (typeof transactionId !== 'string' || !transactionId) throw new Error('A transaction ID is required.');
  const amount = positiveMoney(transaction?.amount);
  const merchant = typeof transaction?.merchant === 'string' ? transaction.merchant.trim() : '';
  const type = transaction?.transaction_type;
  if (!Number.isFinite(amount)) throw new Error('Transaction amount must be greater than zero.');
  if (!merchant || merchant.length > 160) throw new Error('Description must be between 1 and 160 characters.');
  if (!['income', 'expense', 'transfer'].includes(type)) throw new Error('Choose a valid transaction type.');
  if (!transaction.account_id) throw new Error('Choose an account for this transaction.');
  if (type === 'transfer' && (!transaction.transfer_to_account_id || transaction.transfer_to_account_id === transaction.account_id)) throw new Error('Transfers need two different accounts.');
  if (type !== 'transfer' && transaction.transfer_to_account_id) throw new Error('Only transfers can have a destination account.');
  const currency = /^[A-Z]{3}$/.test(transaction.currency || 'PHP') ? (transaction.currency || 'PHP') : 'PHP';
  const occurredAt = transaction.occurred_at || new Date().toISOString();
  if (Number.isNaN(Date.parse(occurredAt))) throw new Error('Enter a valid transaction date.');
  const update = {
    account_id: transaction.account_id,
    transfer_to_account_id: type === 'transfer' ? transaction.transfer_to_account_id : null,
    transaction_type: type, amount, currency, merchant,
    category: typeof transaction.category === 'string' ? transaction.category.trim().slice(0, 60) || 'Other' : 'Other',
    note: typeof transaction.note === 'string' ? transaction.note.trim().slice(0, 1000) || null : null,
    payment_reference: typeof transaction.payment_reference === 'string' ? transaction.payment_reference.trim().slice(0, 120) || null : null,
    receipt_note: typeof transaction.receipt_note === 'string' ? transaction.receipt_note.trim().slice(0, 500) || null : null,
    receipt_path: typeof transaction.receipt_path === 'string' ? transaction.receipt_path.slice(0, 500) || null : null,
    occurred_at: occurredAt,
  };
  return writeHybridFinance({group:'transactions',kind:'update',recordId:transactionId,payload:update,onLocal});
}

export async function updateAccount(accountId, account) {
  if (typeof accountId !== 'string' || !accountId) throw new Error('An account ID is required.');
  const update = {};
  if (typeof account?.name === 'string') {
    const name = account.name.trim();
    if (!name || name.length > 100) throw new Error('Account name must be between 1 and 100 characters.');
    update.name = name;
  }
  if (account?.account_type !== undefined) {
    const allowedTypes = ['bank', 'card', 'e_wallet', 'cash', 'investment', 'other'];
    if (!allowedTypes.includes(account.account_type)) throw new Error('Choose a valid account type.');
    update.account_type = account.account_type;
  }
  if (account?.institution_name !== undefined) {
    update.institution_name = typeof account.institution_name === 'string' ? account.institution_name.trim().slice(0, 100) || null : null;
  }
  if (account?.opening_balance !== undefined) {
    const openingBalance = Number(account.opening_balance);
    if (!Number.isFinite(openingBalance) || Math.abs(openingBalance) >= 1e17) throw new Error('Enter a valid opening balance.');
    update.opening_balance = Math.round(openingBalance * 100) / 100;
  }
  if (typeof account?.is_archived === 'boolean') update.is_archived = account.is_archived;
  if (!Object.keys(update).length) throw new Error('Provide at least one account change.');
  return writeHybridFinance({group:'financial_accounts',kind:'update',recordId:accountId,payload:update});
}

const validBudget = (category, limit) => {
  const name = typeof category === 'string' ? category.trim() : '';
  const amount = positiveMoney(limit);
  if (!name || name.length > 60) throw new Error('Choose a budget category.');
  if (!Number.isFinite(amount)) throw new Error('Budget limit must be greater than zero.');
  return { category: name, monthly_limit: amount };
};
/* Phone automations that could not be logged (movo_automation_inbox): read and resolved by their owner only (RLS). */
export async function listAutomationInbox() {
  const { data, error } = await requireClient().from('movo_automation_inbox')
    .select('id,source,reason,transaction_type,amount,currency,merchant,account_hint,spoken_text,external_reference,occurred_at,status,transaction_id,created_at')
    .eq('status', 'failed').order('created_at', { ascending: false }).limit(100);
  // Until migration 20261102020000 is applied the table does not exist: there is simply nothing to review.
  if (error && /PGRST205|42P01|does not exist|could not find the table/i.test(`${error.code || ''} ${error.message || ''}`)) return [];
  return unwrap({ data, error });
}
export async function resolveAutomationInboxItem(id, { status, transactionId = null }) {
  if (!['logged', 'dismissed', 'failed'].includes(status)) throw new Error('Choose logged, dismissed or failed.');
  if (status === 'failed') {
    // Restore from the Archive: back to "Not logged".
    return unwrap(await requireClient().from('movo_automation_inbox')
      .update({ status: 'failed', transaction_id: null, resolved_at: null }).eq('id', id).select('id,status').single());
  }
  return unwrap(await requireClient().from('movo_automation_inbox')
    .update({ status, transaction_id: status === 'logged' ? transactionId : null, resolved_at: new Date().toISOString() })
    .eq('id', id).select('id,status').single());
}
/** Failed automations the person archived ("dismissed"), newest first; the Archive keeps them 90 days. */
export async function listArchivedAutomations() {
  const { data, error } = await requireClient().from('movo_automation_inbox')
    .select('id,source,reason,transaction_type,amount,currency,merchant,account_hint,spoken_text,external_reference,occurred_at,status,created_at,resolved_at')
    .eq('status', 'dismissed').order('resolved_at', { ascending: false }).limit(200);
  if (error && /PGRST205|42P01|does not exist|could not find the table/i.test(`${error.code || ''} ${error.message || ''}`)) return [];
  return unwrap({ data, error });
}
/** Deletes one archived automation for good (RLS: only the person's own rows). */
export async function deleteAutomationInboxItem(id) {
  return unwrap(await requireClient().from('movo_automation_inbox').delete().eq('id', id).eq('status', 'dismissed'));
}
/** Deletes archived automations older than 90 days. */
export async function purgeArchivedAutomations(days = 90, now = new Date()) {
  const cutoff = new Date(now.getTime() - days * 86400000).toISOString();
  const { error } = await requireClient().from('movo_automation_inbox').delete().eq('status', 'dismissed').lt('resolved_at', cutoff);
  if (error && !/PGRST205|42P01|does not exist|could not find the table/i.test(`${error.code || ''} ${error.message || ''}`)) throw error;
}
async function listBudgetsFromCloud() {
  return fetchAllRows(() => requireClient().from('budgets')
    .select('id,category,monthly_limit,currency,starts_on,is_active', {count:'exact'}).eq('is_active', true)
    .order('category', { ascending: true }).order('id'));
}
export async function createBudget(budget, userId) {
  if (!userId) throw new Error('A signed-in user is required.');
  const now = new Date(); const startsOn = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
  // Re-adding a category removed earlier this month reactivates that row instead of hitting the unique constraint.
  return unwrap(await requireClient().from('budgets').upsert({ user_id: userId, ...validBudget(budget?.category, budget?.monthly_limit), currency: /^[A-Z]{3}$/.test(budget?.currency || '') ? budget.currency : 'PHP', starts_on: startsOn, is_active: true }, { onConflict: 'user_id,category,starts_on' }).select().single());
}
export async function updateBudget(budgetId, budget) {
  if (typeof budgetId !== 'string' || !budgetId) throw new Error('A budget ID is required.');
  return unwrap(await requireClient().from('budgets').update({ ...validBudget(budget?.category, budget?.monthly_limit), ...(/^[A-Z]{3}$/.test(budget?.currency || '') ? { currency: budget.currency } : {}) }).eq('id', budgetId).select().single());
}
export async function removeBudget(budgetId) {
  if (typeof budgetId !== 'string' || !budgetId) throw new Error('A budget ID is required.');
  return unwrap(await requireClient().from('budgets').update({ is_active: false }).eq('id', budgetId).select().single());
}

/* ---------- preferences synced across the person's devices (RLS: owner only) ---------- */
export async function loadPreferences(userId) {
  if (!userId) throw new Error('A signed-in user is required.');
  return unwrap(await requireClient().from('user_preferences').select('user_id,prefs,stickers,updated_at').eq('user_id', userId).maybeSingle());
}
export async function savePreferences(userId, prefs, stickers) {
  if (!userId) throw new Error('A signed-in user is required.');
  const row = { user_id: userId, prefs, updated_at: new Date().toISOString() };
  if (Array.isArray(stickers)) row.stickers = stickers;
  return unwrap(await requireClient().from('user_preferences').upsert(row, { onConflict: 'user_id' }).select('updated_at').single());
}
/**
 * Saves preferences only if the account's copy is still the one this device read (`expectedUpdatedAt`; null when
 * there was no row yet). Returns the new row, or null when another device or the server changed it first, in which
 * case the caller reloads, merges and tries again.
 */
export async function savePreferencesIfUnchanged(userId, prefs, stickers, expectedUpdatedAt) {
  if (!userId) throw new Error('A signed-in user is required.');
  const row = { prefs, updated_at: new Date().toISOString() };
  if (Array.isArray(stickers)) row.stickers = stickers;
  const client = requireClient();
  if (!expectedUpdatedAt) {
    const { data, error } = await client.from('user_preferences').insert({ user_id: userId, ...row }).select('updated_at').maybeSingle();
    if (error) { if (error.code === '23505') return null; throw error; }
    return data;
  }
  const { data, error } = await client.from('user_preferences').update(row)
    .eq('user_id', userId).eq('updated_at', expectedUpdatedAt).select('updated_at').maybeSingle();
  if (error) throw error;
  return data || null;
}

/**
 * Permanently deletes the signed-in user's own records. Row-level security limits every delete to auth.uid();
 * the explicit user filter is a second guard. Transactions go before accounts (accounts are referenced with
 * ON DELETE RESTRICT); deleting conversations cascades to their messages and server-side mappings.
 */
/** Permanently deletes the signed-in person's MOVO account and all of its cloud data (server: api/account/delete.js). */
export async function deleteMyAccount(confirmedOwnerId) {
  const session = unwrap(await requireClient().auth.getSession())?.session;
  if (!session?.access_token) throw new Error('sign_in_required');
  if (!confirmedOwnerId || session.user?.id !== confirmedOwnerId) throw new Error('account_changed');
  const response = await fetch(apiUrl('/api/account/delete'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
    body: JSON.stringify({ confirm: 'DELETE' }),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || !result.deleted) throw new Error(result.error || 'delete_failed');
  return true;
}

export async function deleteAllCloudData(userId) {
  if (!userId) throw new Error('A signed-in user is required.');
  const client = requireClient();
  // Remove private QR objects before account rows are cleared; RLS restricts this to the current owner.
  await removeAllAccountQr(userId);
  // Direct transaction deletes are denied: reverse linked financial effects first.
  // Fail closed when the migration is unavailable; never fall back to raw deletes.
  unwrap(await client.rpc('delete_all_transactions_with_reversals', { p_expected_user_id: userId }));
  const consent = await client.from('movo_ai_financial_consent').delete().eq('user_id', userId);
  if (consent.error && !isMissingTable(consent.error)) throw consent.error;
  for (const table of ['budgets', 'financial_accounts', 'movo_ai_conversations']) {
    unwrap(await client.from(table).delete().eq('user_id', userId));
  }
  // Synced preferences live in an optional table: if its migration is not applied yet there is nothing to delete.
  const prefs = await client.from('user_preferences').delete().eq('user_id', userId);
  if (prefs.error && !isMissingTable(prefs.error)) throw prefs.error;
}


/** Reattach reversed bill, subscription, schedule, loan and receivable effects to an archived transaction restored with a new ID. */
export async function restoreTransactionLinks(reversedTransactionId, restoredTransactionId) {
  if (typeof reversedTransactionId !== 'string' || !reversedTransactionId || typeof restoredTransactionId !== 'string' || !restoredTransactionId) {
    throw new Error('Both transaction IDs are required.');
  }
  return unwrap(await requireClient().rpc('restore_transaction_links', {
    p_reversed_transaction_id: reversedTransactionId,
    p_restored_transaction_id: restoredTransactionId,
  }));
}

// Offline reading (owner, 2026-11-12): the last copy of each list is shown when the cloud cannot be reached.
export const listBudgets = (...args) => cachedList('budgets', () => listBudgetsFromCloud(...args));
