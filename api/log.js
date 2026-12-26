
const activeSession = require('./_lib/activeSession');
const { hasPlan } = require('./lib/planAccess');
const crypto = require('crypto');
const { createClient } = require('@supabase/supabase-js');

const MAX_BODY_BYTES = 8192;
const KEY_RE = /^[a-f0-9]{32,128}$/i;
const { cleanText, amountValue, accountFor, automationSource } = require('./_lib/payment');
const { parseVoice, guessCategory } = require('./_lib/voice');
const { parseMessage, excludedAlert } = require('./_lib/messageText');
// Every channel that may post here; stored as transactions.source (see migration 20261102010000).
const SOURCES = new Set(['applepay', 'googlepay', 'bank', 'notification', 'siri_shortcut', 'android_assistant']);
const SOURCE_LABELS = { applepay: 'Wallet payment', googlepay: 'Google Pay', bank: 'bank notification', notification: 'notification', siri_shortcut: 'Voice shortcut', android_assistant: 'Android assistant' };
const VOICE_SOURCES = new Set(['siri_shortcut', 'android_assistant']);
// Every reply carries a short human sentence in `message`, so a Shortcut can show it as-is and never claims success
// for a request that failed.
const ERROR_MESSAGES = {
  method_not_allowed: 'Use POST to send payments to MOVO.',
  payload_too_large: 'That request was too large for MOVO.',
  automation_service_unavailable: 'MOVO automation is unavailable right now. Add this payment in the app.',
  invalid_registration: 'This device could not be registered. Open MOVO and try again.',
  sign_in_required: 'Sign in to MOVO to register this device.',
  pro_plus_required: 'Automatic logging is part of MOVO Platinum. Check your plan in MOVO, or add this payment in the app.',
  key_already_registered: 'This device key belongs to another MOVO account. Reset the key in MOVO.',
  invalid_revocation: 'That device key could not be revoked.',
  invalid_action: 'MOVO did not recognise that request.',
  invalid_device_key: 'In Automatic logging, use Copy key and replace the Authorization value in Shortcuts.',
  device_not_registered: 'This device is not registered with MOVO. Open Automatic logging in MOVO and try again.',
  invalid_transaction: 'MOVO did not get a valid amount for this payment, so nothing was logged.',
  invalid_transaction_date: 'The payment date was not valid, so nothing was logged.',
  account_required: 'Add an account in MOVO first, then this payment can be logged.',
  account_match_required: 'MOVO could not tell which account this was. Choose a default account in Automatic logging.',
  account_invalid: 'That account is archived or not yours, so nothing was logged.',
  clarification_required: 'Say one amount and what it was for, for example “I spent 150 pesos on lunch”.',
  transfer_accounts_missing: 'Say both accounts, for example “I transferred 500 from BPI to GCash”.',
  transfer_account_match_required: 'MOVO could not tell which of your accounts you meant. Use the account names shown in MOVO.',
  transfer_same_account: 'A transfer needs two different accounts.',
  transfer_currency_mismatch: 'Both accounts need the same currency for a transfer. Log this one in the app.',
  transfer_unavailable: 'Voice transfers are not switched on for MOVO yet. Log this transfer in the app.',
  rate_limited: 'Too many payments in a short time. MOVO will accept more in a minute.',
  automation_request_failed: 'MOVO could not log this payment. Open MOVO to add it.',
  unconfirmed_result: 'MOVO could not confirm the result. Check your records before trying again.',
};
const confirmed = result => typeof result?.transaction_id === 'string' && result.transaction_id.trim() && typeof result.duplicate === 'boolean';
function json(res, status, body) {
  res.setHeader('Cache-Control', 'no-store'); res.setHeader('X-Content-Type-Options', 'nosniff');
  const out = body && body.error ? { ...body, success: false, message: body.message || ERROR_MESSAGES[body.error] || ERROR_MESSAGES.automation_request_failed } : body;
  // `notice` is what a background automation should show: the reply for a new record or a problem. It is left out for
  // a duplicate or an ignored non-payment (promos, OTPs), so a bank-notification shortcut needs one "has any value"
  // check (a missing key never has a value in Shortcuts).
  if (out && typeof out === 'object' && !out.ignored && !(out.success && out.duplicate) && out.message) out.notice = String(out.message);
  return res.status(status).json(out);
}
function sha256(value) { return crypto.createHash('sha256').update(String(value)).digest('hex'); }
function clients() {
  const url = process.env.SUPABASE_URL || process.env.REACT_APP_SUPABASE_URL;
  const anon = process.env.SUPABASE_ANON_KEY || process.env.REACT_APP_SUPABASE_ANON_KEY;
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !anon || !service) return null;
  const options = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
  return { auth: createClient(url, anon, options), admin: createClient(url, service, options) };
}
// A generated shortcut may already have typed “Bearer”, or brackets, around the pasted value. The key itself is still checked in full.
function bearer(req) { const match = /^\[?Bearer\s+(?:\[?Bearer\s+)?([^\s[\]]+)\]?$/i.exec(String(req.headers.authorization || '').trim()); return match ? match[1] : ''; }
function idempotencyKey({ source, amount, merchant, card, occurredAt, reference, type = 'expense' }) {
  // Per device retry key. Cross-channel duplicates are matched separately in the database (log_automation_transaction_v2).
  const kind = type === 'income' ? 'income|' : '';
  const stable = reference ? `${kind}${source}|ref:${reference.toLowerCase()}|${amount.toFixed(2)}|${merchant.toLowerCase()}|${card.toLowerCase()}` : kind + [source, amount.toFixed(2), merchant.toLowerCase(), card.toLowerCase(), String(Math.floor(Date.parse(occurredAt) / 60000))].join('|');
  return sha256(stable);
}
// Failures after the device key is verified are kept for the person to review in MOVO ("While you were away"), so a
// payment is never silently lost. Recording is best-effort: if it fails, the original error is still returned.
const REVIEW_REASONS = { account_match_required: 1, account_required: 1, account_invalid: 1, clarification_required: 1, invalid_transaction: 1, rate_limited: 1 };
async function saveForReview(api, review, error) {
  if (!review) return false;
  const reason = REVIEW_REASONS[error] ? error : error === 'invalid_transaction_date' ? 'invalid_transaction' : 'server_error';
  const minute = String(Math.floor(Date.now() / 60000));
  const requestId = sha256(['review', review.source, review.type, review.amount || 0, (review.retryMerchant || review.merchant || '').toLowerCase(), (review.card || '').toLowerCase(), review.text || '', review.reference || '', review.reference ? '' : minute].join('|'));
  try {
    const { data, error: rpcError } = await api.admin.rpc('record_automation_failure', {
      p_token_hash: review.tokenHash, p_request_id: requestId, p_user_id: review.userId, p_source: review.source, p_reason: reason,
      p_transaction_type: review.type, p_amount: review.amount || null, p_currency: review.currency || null, p_merchant: review.merchant || null,
      p_account_hint: review.card || null, p_spoken_text: review.text || null, p_external_reference: review.reference || null,
      p_occurred_at: review.occurredAt || new Date().toISOString(),
    });
    if (rpcError) { console.error('[movo-automation] review save failed'); return false; }
    return Boolean(data);
  } catch {
    console.error('[movo-automation] review save failed');
    return false;
  }
}
module.exports = async function handler(req, res) {
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return json(res, 405, { error: 'method_not_allowed' }); }
  if (Number(req.headers['content-length'] || 0) > MAX_BODY_BYTES) return json(res, 413, { error: 'payload_too_large' });
  const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};
  if (Buffer.byteLength(JSON.stringify(body), 'utf8') > MAX_BODY_BYTES) return json(res, 413, { error: 'payload_too_large' });
  const action = body.action || 'log', token = bearer(req), api = clients();
  let stage = 'request_received';
  let review = null;
  // An error reply that also keeps the attempt for review in the app once the device is known.
  const fail = async (status, error, extra = {}) => {
    const saved = await saveForReview(api, review, error);
    const base = extra.message || ERROR_MESSAGES[error] || ERROR_MESSAGES.automation_request_failed;
    return json(res, status, { error, ...extra, savedForReview: saved, message: saved ? `${base} Saved in MOVO so you can log it from the app.` : base });
  };
  if (!api) { console.error('[movo-automation] request failed', { stage, reason: 'service_not_configured' }); return json(res, 503, { error: 'automation_service_unavailable' }); }
  try {
    if (action === 'register') {
      const deviceKey = typeof body.deviceKey === 'string' ? body.deviceKey : '';
      if (!token || !KEY_RE.test(deviceKey)) return json(res, 400, { error: 'invalid_registration' });
      const { data: authData, error: authError, sessionHandle } = await activeSession(api.auth, token);
      if (authError || !authData?.user?.id) return json(res, 401, { error: 'sign_in_required' });
      if (!(await hasPlan(api.admin, authData.user.id, 'pro_plus'))) return json(res, 403, { error: 'pro_plus_required' });
      const tokenHash = sha256(deviceKey);
      // Optional default account for unmatched card names; it must be one of this person's open accounts.
      let defaultAccountId = null;
      if (typeof body.defaultAccountId === 'string' && /^[0-9a-f-]{36}$/i.test(body.defaultAccountId)) {
        const { data: owned, error: ownedError } = await api.admin.from('financial_accounts').select('id').eq('id', body.defaultAccountId).eq('user_id', authData.user.id).eq('is_archived', false).maybeSingle();
        if (ownedError) throw ownedError;
        if (!owned) return json(res, 409, { error: 'account_invalid' });
        defaultAccountId = owned.id;
      }
      // The unique key arbitrates simultaneous first registrations. A retry
      // may change metadata but must never transfer or reactivate a credential.
      const metadata = {
        session_handle: sessionHandle,
        label: body.platform === 'android' ? 'Android automation' : 'iOS Shortcuts',
        default_account_id: defaultAccountId
      };
      const { error } = await api.admin.from('movo_automation_tokens')
        .insert({ token_hash: tokenHash, user_id: authData.user.id, active: true, ...metadata });
      if (error?.code === '23505') {
        const retry = await api.admin.from('movo_automation_tokens').update(metadata)
          .eq('token_hash', tokenHash).eq('user_id', authData.user.id).eq('active', true)
          .select('user_id').maybeSingle();
        if (retry.error) throw retry.error;
        if (!retry.data) return json(res, 409, { error: 'key_already_registered' });
      } else if (error) throw error;
      return json(res, 200, { success: true, registered: true, defaultAccount: Boolean(defaultAccountId), message: 'This device is registered with MOVO.' });
    }
    if (action === 'revoke') {
      // Possession of a device key may revoke only that same key; no account session is needed.
      if (!KEY_RE.test(token)) return json(res, 400, { error: 'invalid_revocation' });
      const { error } = await api.admin.from('movo_automation_tokens')
        .update({ active: false }).eq('token_hash', sha256(token));
      if (error) throw error;
      return json(res, 200, { success: true, revoked: true, message: 'The old device key was revoked.' });
    }
    if (action === 'google_pay') {
      stage = 'google_pay_settings';
      if (!token || typeof body.deviceKey !== 'string' || !KEY_RE.test(body.deviceKey)
        || (body.enabled !== undefined && typeof body.enabled !== 'boolean')) {
        return json(res, 400, { error: 'invalid_registration' });
      }
      const { data: authData, error: authError } = await activeSession(api.auth, token);
      const owner = authData?.user?.id;
      if (authError || !owner) return json(res, 401, { error: 'sign_in_required' });
      if (body.enabled === true && !(await hasPlan(api.admin, owner, 'pro_plus'))) return json(res, 403, { error: 'pro_plus_required' });
      const devices = api.admin.from('movo_automation_tokens');
      const reading = body.enabled === undefined;
      const query = reading ? devices.select('google_pay_enabled') : devices.update({ google_pay_enabled: body.enabled });
      const owned = query.eq('token_hash', sha256(body.deviceKey)).eq('user_id', owner).eq('active', true);
      const { data: device, error } = await (reading ? owned : owned.select('google_pay_enabled')).maybeSingle();
      if (error) throw error;
      if (!device) return json(res, 404, { error: 'device_not_registered' });
      return json(res, 200, { success: true, enabled: device.google_pay_enabled === true });
    }
    if (action !== 'log') return json(res, 400, { error: 'invalid_action' });
    stage = 'authenticate_device';
    if (!KEY_RE.test(token)) return json(res, 401, { error: 'invalid_device_key' });
    const tokenHash = sha256(token);
    const channel = automationSource(body.source);
    const source = SOURCES.has(channel) ? channel : 'notification';
    const fields = source === 'googlepay' ? 'user_id,active,default_account_id,google_pay_enabled' : 'user_id,active,default_account_id';
    const { data: registered, error: tokenError } = await api.admin.from('movo_automation_tokens').select(fields + ',session_handle').eq('token_hash', tokenHash).maybeSingle();
    if (tokenError) throw tokenError;
    if (!registered?.active) return json(res, 401, { error: 'device_not_registered' });
    if (registered.session_handle) {
      const live = await api.admin.rpc('movo_automation_session_active', { p_token_hash: tokenHash });
      if (live.error) throw live.error;
      if (live.data !== true) return json(res, 401, { error: 'device_not_registered' });
    }
    if (source === 'googlepay' && registered.google_pay_enabled !== true) {
      return json(res, 200, { success: false, ignored: true, reason: 'connector_disabled' });
    }
    if (!(await hasPlan(api.admin, registered.user_id, 'pro_plus'))) return json(res, 403, { error: 'pro_plus_required' });
    stage = 'validate_transaction';
    // Reject unsafe alerts before building an inbox entry, including requests that
    // contain both a shortcut-extracted amount and the original notification.
    if (typeof body.text === 'string' && excludedAlert(body.text)) {
      return json(res, 200, { success: false, ignored: true, reason: 'not_a_transaction', message: 'Not a payment message, so MOVO ignored it.' });
    }
    review = { tokenHash, userId: registered.user_id, source, type: body.type === 'income' ? 'income' : 'expense', text: cleanText(body.text, 300), amount: amountValue(body.amount), merchant: cleanText(body.merchant, 160), card: cleanText(body.card || body.account, 100), reference: cleanText(body.reference, 120) };
    // Voice paths may send the spoken sentence instead of fields; it is parsed here, never trusted blindly.
    // Other channels may send a bank / e-wallet message (SMS, email, Android notification) as `text`.
    let voice = null; let message = null;
    if (typeof body.text === 'string' && body.text.trim() && (body.amount === undefined || body.amount === null || body.amount === '')) {
      if (VOICE_SOURCES.has(source)) {
        voice = parseVoice(body.text);
        // Unclear transfers are refused with a clear reason (the review inbox holds income and expenses only).
        if (!voice.ok && /^transfer_/.test(voice.reason)) return json(res, 422, { error: voice.reason, reason: voice.reason });
        if (!voice.ok) return fail(422, 'clarification_required', { reason: voice.reason });
      } else {
        message = parseMessage(body.text, { app: cleanText(body.app || body.sender, 60) });
        if (!message.ok && message.reason === 'not_a_transaction') {
          // One-time codes, log-in alerts and promos: nothing is logged and nothing is stored.
          review = null;
          return json(res, 200, { success: false, ignored: true, reason: 'not_a_transaction', message: 'Not a payment message, so MOVO ignored it.' });
        }
        if (!message.ok) return fail(422, 'clarification_required', { reason: message.reason, message: 'MOVO could not identify one payment amount in that message.' });
        voice = { ...message, accountHint: message.accountHint };
      }
    }
    // Apple Wallet alerts arrive as `notification` (a separate channel from the tap trigger, so a tap reported by both
    // is caught by the cross-source checks) but are labelled by where they came from.
    const label = message && /^(?:apple\s+)?wallet$/i.test(cleanText(body.app, 60)) ? 'Wallet' : SOURCE_LABELS[source];
    const amount = voice ? voice.amount : amountValue(body.amount);
    // Wallet sometimes reports a payment without a merchant name; keep the payment rather than dropping it.
    const fallback = source === 'applepay' ? 'Wallet purchase' : `${SOURCE_LABELS[source].replace(/^./, c => c.toUpperCase())} purchase`;
    const supplied = cleanText(body.merchant, 160);
    const merchant = voice ? cleanText(voice.merchant, 160) : (supplied || (amount ? fallback : ''));
    // Keep pre-rename retry keys for generated placeholders only. Never rewrite a supplied merchant.
    let retryMerchant = merchant;
    if (message?.walletFallback) retryMerchant = message.type === 'income' ? 'Apple Pay refund' : 'Apple Pay purchase';
    if (!voice && !supplied && amount && source === 'applepay') retryMerchant = 'Apple Pay purchase';
    if (!voice && !supplied && amount && source === 'siri_shortcut') retryMerchant = 'Siri purchase';
    const card = cleanText(voice ? (body.card || body.account || voice.accountHint) : (body.card || body.account), 100);
    const reference = cleanText(body.reference || (message && message.reference), 120);
    const type = (voice && voice.type) || (body.type === 'income' ? 'income' : 'expense');
    const requestedCurrency = typeof body.currency === 'string' && /^[A-Z]{3}$/.test(body.currency.trim().toUpperCase()) ? body.currency.trim().toUpperCase() : (voice && voice.currency) || '';
    Object.assign(review, { type, amount, merchant, retryMerchant, card, currency: requestedCurrency });
    if (!amount || !merchant) return fail(400, 'invalid_transaction');
    const parsedDate = body.occurredAt ? Date.parse(body.occurredAt) : voice ? Date.parse(voice.occurredAt) : Date.now();
    if (!Number.isFinite(parsedDate) || parsedDate < Date.now() - 366 * 86400000 || parsedDate > Date.now() + 86400000) return fail(400, 'invalid_transaction_date');
    const occurredAt = new Date(parsedDate).toISOString();
    review.occurredAt = occurredAt;
    stage = 'match_account';
    const { data: accounts, error: accountsError } = await api.admin.from('financial_accounts').select('id,name,account_type,institution_name,currency,is_archived,display_order').eq('user_id', registered.user_id).eq('is_archived', false).order('display_order', { ascending: true });
    if (accountsError) throw accountsError;
    if (type === 'transfer') {
      // A transfer moves money between two of the person's own accounts; both are named, never guessed.
      const from = accountFor(accounts || [], voice.fromHint); const to = accountFor(accounts || [], voice.toHint);
      const reply = (status, error) => json(res, status, { error });
      if (!from || !to) return reply(409, 'transfer_account_match_required');
      if (from.id === to.id) return reply(422, 'transfer_same_account');
      const currency = requestedCurrency || from.currency || 'PHP';
      if (from.currency !== currency || to.currency !== currency) return reply(422, 'transfer_currency_mismatch');
      const transferId = idempotencyKey({ source, amount, merchant: `${from.id}>${to.id}`, card: '', occurredAt, reference, type });
      const transferNote = [`Logged from ${label}`, reference ? `Ref ${reference}` : ''].filter(Boolean).join(' · ');
      stage = 'persist_transfer';
      const { data: moved, error: moveError } = await api.admin.rpc('log_automation_transfer', { p_token_hash: tokenHash, p_request_id: transferId, p_user_id: registered.user_id, p_from_account_id: from.id, p_to_account_id: to.id, p_amount: amount, p_currency: currency, p_occurred_at: occurredAt, p_note: transferNote, p_source: source, p_external_reference: reference || null });
      if (moveError) {
        const text = `${moveError.code || ''} ${moveError.message || ''}`;
        if (/PGRST202|could not find the function|does not exist/i.test(text)) return reply(503, 'transfer_unavailable');
        if (text.includes('rate_limited')) return reply(429, 'rate_limited');
        if (text.includes('transfer_currency_mismatch')) return reply(422, 'transfer_currency_mismatch');
        if (text.includes('transfer_same_account')) return reply(422, 'transfer_same_account');
        if (text.includes('account_invalid')) return reply(409, 'account_invalid');
        if (text.includes('token_invalid')) return reply(401, 'device_not_registered');
        if (text.includes('invalid_transaction') || text.includes('invalid_request')) return reply(400, 'invalid_transaction');
        throw moveError;
      }
      if (!confirmed(moved)) return reply(502, 'unconfirmed_result');
      const said = moved?.duplicate ? `Already in MOVO: transfer of ${currency} ${amount.toFixed(2)} from ${from.name} to ${to.name}. Not added twice.` : `Logged transfer of ${currency} ${amount.toFixed(2)} from ${from.name} to ${to.name}.`;
      console.info('[movo-automation] transfer persisted', { source, duplicate: Boolean(moved?.duplicate) });
      return json(res, 200, { success: true, duplicate: Boolean(moved?.duplicate), transactionId: moved?.transaction_id || null, type, amount, currency, fromAccount: from.name, toAccount: to.name, source, message: said });
    }
    const account = accountFor(accounts || [], card) || (registered.default_account_id && (accounts || []).find(a => a.id === registered.default_account_id)) || null;
    if (!account) return fail(409, accounts?.length ? 'account_match_required' : 'account_required');
    const requestId = idempotencyKey({ source, amount, merchant: retryMerchant, card, occurredAt, reference, type });
    const note = [`Logged from ${label}`, card ? `Account hint: ${card}` : '', reference ? `Ref ${reference}` : '', message ? message.text : ''].filter(Boolean).join(' · ').slice(0, 1000);
    const category = cleanText(body.category, 40) || (message && message.transfer ? 'transfer' : guessCategory(`${merchant} ${voice ? body.text : ''}`, type));
    stage = 'persist_transaction';
    // One shared, idempotent path for every channel: request retries, cross-source duplicates, RLS-equivalent
    // ownership checks and rate limits all live in log_automation_transaction_v2.
    let { data: result, error: rpcError } = await api.admin.rpc('log_automation_transaction_v2', { p_token_hash: tokenHash, p_request_id: requestId, p_user_id: registered.user_id, p_account_id: account.id, p_transaction_type: type, p_amount: amount, p_currency: requestedCurrency || account.currency || 'PHP', p_merchant: merchant, p_category: category, p_occurred_at: occurredAt, p_note: note, p_source: source, p_external_reference: reference || null });
    if (rpcError && /PGRST202|could not find the function|does not exist/i.test(String(rpcError.code || '') + ' ' + String(rpcError.message || ''))) {
      // Fail closed: the legacy RPC does not enforce the v2 cross-source idempotency contract.
      console.error('[movo-automation] required v2 migration missing');
      return json(res, 503, { error: 'automation_service_unavailable' });
    }
    if (rpcError) {
      const message = String(rpcError.message || '');
      if (message.includes('rate_limited')) return fail(429, 'rate_limited');
      if (message.includes('account_invalid')) return fail(409, 'account_invalid');
      if (message.includes('token_invalid')) return json(res, 401, { error: 'device_not_registered' });
      if (message.includes('invalid_transaction') || message.includes('invalid_request')) return fail(400, 'invalid_transaction');
      throw rpcError;
    }
    if (!confirmed(result)) return json(res, 502, { error: 'unconfirmed_result' });
    const { error: usageError } = await api.admin.from('movo_automation_tokens').update({ last_used_at: new Date().toISOString() }).eq('token_hash', tokenHash);
    if (usageError) console.error('[movo-automation] usage timestamp update failed');
    console.info('[movo-automation] transaction persisted', { source, type, duplicate: Boolean(result?.duplicate), transactionIdPresent: Boolean(result?.transaction_id) });
    const cur = requestedCurrency || account.currency || 'PHP';
    const spoken = result?.duplicate ? `Already in MOVO: ${cur} ${amount.toFixed(2)} at ${merchant}. Not added twice.` : `Logged ${type === 'income' ? 'income ' : ''}${cur} ${amount.toFixed(2)} at ${merchant} in ${account.name}.`;
    return json(res, 200, { success: true, duplicate: Boolean(result?.duplicate), matchedBy: result?.matched_by || null, transactionId: result?.transaction_id || null, type, amount, currency: requestedCurrency || account.currency || 'PHP', merchant, source, message: spoken });
  } catch {
    console.error('[movo-automation] request failed', { stage });
    return fail(500, 'automation_request_failed');
  }
};
module.exports._test = { sha256, cleanText, amountValue, accountFor, idempotencyKey, SOURCES };
