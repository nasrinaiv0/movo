const { reserveAI } = require('../lib/aiBudget');
const { hasPlan } = require('../lib/planAccess');
'use strict';
const activeSession = require('../_lib/activeSession');


const { createClient } = require('@supabase/supabase-js');
const { classifyNasrinAIKeyFormat } = require('./key-format.cjs');
const { parseVoiceResponse } = require('./voice-stream.cjs');
const { askOpenRouter, openRouterConfigured } = require('./openrouter-fallback.cjs');
const { transcribeAudio } = require('./transcription.cjs');
const { clients } = require('../lib/referralAuth');
const { highRiskText, submitAIReport } = require('../lib/moderation');

const MAX_MESSAGE_CHARS = 1600;
const MAX_UPSTREAM_CONTEXT_CHARS = 3800;
const MAX_CONTEXT_TRANSACTIONS = 40;
const MAX_RESPONSE_CHARS = 12000;
const DEFAULT_NASRINAI_URL = 'https://nasrinai.com';
const HISTORY_PAGE_SIZE = 25;
const MESSAGE_PAGE_SIZE = 200;

function pageOffset(value) {
  if (value === undefined) return 0;
  if (typeof value !== 'string' || !/^\d{1,9}$/.test(value)) return null;
  return Number(value);
}

const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

const isUuid = value => typeof value === 'string' && UUID.test(value);

// An assistant response must have a durable, reportable server message. Never
// fall back to the client-writable history path when this contract fails.
function verifiedTurn(data, requestedId, prompt, reply) {
  if (data?.error || !isUuid(data?.conversationId) || (requestedId && data.conversationId !== requestedId)
      || !Array.isArray(data.messages) || data.messages.length !== 2) return false;
  const [user, assistant] = data.messages;
  return isUuid(user?.id) && isUuid(assistant?.id) && user.id !== assistant.id
    && user.role === 'user' && user.content === prompt && user.server_generated === false
    && assistant.role === 'assistant' && assistant.content === reply && assistant.server_generated === true;
}

const historyMessage = ({ id, role, content, created_at, server_generated }) => ({ id, role, content, createdAt: created_at, ...(role === 'assistant' && server_generated === true && process.env.MOVO_AI_REPORTS_ENABLED === 'true' ? { reportable: true } : {}) });

function json(res, status, body) {
  res.status(status).setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store, private');
  res.end(JSON.stringify(body));
}

function allowedOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return true; // native/server-to-server clients still need bearer auth
  let parsed;
  try { parsed = new URL(origin); } catch { return false; }
  const configured = String(process.env.MOVO_ALLOWED_ORIGINS || 'https://movo.nasrinai.com,https://movo-lime.vercel.app')
    .split(',').map((s) => s.trim()).filter(Boolean);
  // Permit only this deployment's own HTTPS origin for preview acceptance.
  // Production never trusts arbitrary previews, sibling deployments or aliases.
  const previewHost = String(process.env.VERCEL_URL || '').toLowerCase();
  if (process.env.VERCEL_ENV === 'preview' && /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.vercel\.app$/.test(previewHost)) {
    configured.push('https://' + previewHost);
  }
  if (process.env.NODE_ENV !== 'production') configured.push('http://localhost:3000');
  return parsed.protocol === 'https:' && configured.includes(parsed.origin)
    || process.env.NODE_ENV !== 'production' && parsed.origin === 'http://localhost:3000';
}

function safeText(value, max = 4000) {
  return typeof value === 'string'
    ? value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, max)
    : '';
}

function selectRelevantTransactions(transactions, message, accounts = []) {
  const stopWords = new Set(['about','after','again','also','amount','and','are','can','could','did','does','for','from','have','help','how','into','last','most','much','my','please','show','spending','summarize','that','the','their','then','this','transactions','what','when','which','with','would','your']);
  const tokens = String(message || '').toLowerCase().match(/[a-z0-9]{3,}/g) || [];
  const terms = [...new Set(tokens.filter((word) => !stopWords.has(word)))].slice(0, 8);
  const rows = Array.isArray(transactions) ? transactions : [];
  const matched = terms.length ? rows.filter((row) => {
    const account = accounts.find((item) => item.id === row.account_id);
    const haystack = [row.merchant, row.category, row.transaction_type, account?.name].join(' ').toLowerCase();
    return terms.some((term) => haystack.includes(term));
  }) : [];
  const selected = matched.length ? matched : rows;
  return selected.slice(0, MAX_CONTEXT_TRANSACTIONS);
}

function safeFieldText(value, max = 100) {
  return safeText(value, max).replace(/[\r\n\t]+/g, ' ').replace(/\s{2,}/g, ' ').trim();
}

function finiteNumber(value) {
  if (value === null || value === undefined || typeof value === 'boolean') return null;
  if (typeof value === 'string' && !value.trim()) return null;
  if (typeof value !== 'number' && typeof value !== 'string') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function safeCurrency(value) {
  const currency = typeof value === 'string' ? value.trim().toUpperCase() : '';
  return /^[A-Z]{3}$/.test(currency) ? currency : null;
}

function safeTimestamp(value) {
  if (typeof value !== 'string' || !value.trim()) return null;
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) ? new Date(timestamp).toISOString() : null;
}

function safeDateOnly(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(value + 'T00:00:00.000Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value ? value : null;
}

function safeTransactionType(value) {
  const type = safeFieldText(value, 20).toLowerCase();
  return ['income', 'expense', 'transfer'].includes(type) ? type : null;
}

function buildFinancialContext(input = {}) {
  const source = input && typeof input === 'object' ? input : {};
  const accounts = Array.isArray(source.accounts) ? source.accounts : [];
  const transactions = Array.isArray(source.transactions) ? source.transactions : [];
  const budgets = Array.isArray(source.budgets) ? source.budgets : [];

  const safeAccounts = accounts.slice(0, 50).map((a) => ({
    name: safeFieldText(a?.name, 100),
    type: safeFieldText(a?.account_type, 30),
    // Unknown currency stays unknown; never silently label an amount as PHP.
    currency: safeCurrency(a?.currency),
    opening_balance: finiteNumber(a?.opening_balance),
    archived: Boolean(a?.is_archived)
  }));

  const safeTransactions = transactions.slice(0, MAX_CONTEXT_TRANSACTIONS)
    .map((t) => ({
      date: safeTimestamp(t?.occurred_at),
      description: safeFieldText(t?.merchant, 120),
      category: safeFieldText(t?.category, 60),
      type: safeTransactionType(t?.transaction_type),
      amount: finiteNumber(t?.amount),
      currency: safeCurrency(t?.currency),
      account: safeFieldText((accounts.find((a) => a?.id === t?.account_id) || {}).name || 'Account', 100)
    }))
    // Do not turn invalid/missing amounts into zero or pass unknown transaction
    // types to the model as if they were recognized ledger entries.
    .filter((transaction) => transaction.amount !== null && transaction.type !== null);

  const safeBudgets = budgets.slice(0, 50).map((b) => ({
    category: safeFieldText(b?.category, 60),
    monthly_limit: finiteNumber(b?.monthly_limit),
    currency: safeCurrency(b?.currency),
    starts_on: safeDateOnly(b?.starts_on),
    active: Boolean(b?.is_active)
  }));

  return { accounts: safeAccounts, recent_transactions: safeTransactions, budgets: safeBudgets };
}

// Send the actual question separately from bounded finance context. The upstream
// MOVO scope treats context as transient data and suppresses platform retrieval.
function buildContextPayload(context) {
  const compact = {
    accounts: (context.accounts || []).slice(0, 12),
    recent_transactions: (context.recent_transactions || []).slice(0, MAX_CONTEXT_TRANSACTIONS),
    budgets: (context.budgets || []).slice(0, 12)
  };
  const assemble = () => JSON.stringify(compact);
  while (assemble().length > MAX_UPSTREAM_CONTEXT_CHARS) {
    if (compact.recent_transactions.length) compact.recent_transactions.pop();
    else if (compact.budgets.length) compact.budgets.pop();
    else if (compact.accounts.length) compact.accounts.pop();
    else break;
  }
  return assemble();
}

// Never attach upstream conversation identifiers. A server-only scope flag
// makes the upstream API reject non-service use and disables external context.
function buildUpstreamBody(message, context) {
  return {
    message: safeText(message, MAX_MESSAGE_CHARS),
    context_scope: 'movo',
    context: buildContextPayload(context)
  };
}

function hasConfirmedMovoScope(payload) {
  // A nested confirmation only covers its own answer. A contradictory
  // marker anywhere we read answer text invalidates the entire response.
  const envelopes = [payload, payload?.data, payload?.message, payload?.assistant,
    payload?.data?.message, payload?.data?.assistant];
  if (envelopes.some(item => item?.context_scope !== undefined && item.context_scope !== 'movo')) return false;
  if (payload?.context_scope === 'movo') return true;
  return payload?.data?.context_scope === 'movo' && !extractReply({ ...payload, data: undefined });
}

// Upstream error bodies may contain provider details, so expose only known,
// stable application error codes. Never persist/log the upstream message/body.
const SAFE_UPSTREAM_ERROR_CODES = new Set([
  'ai_unavailable',
  'budget_reached',
  'budget_reconciliation_unavailable',
  'budget_reconciliation_conflict',
  'invalid_context',
  'invalid_context_scope',
  'invalid_request',
  'forbidden',
  'unauthenticated',
  'not_found',
  'model_unavailable',
  'attachment_unsupported',
  'service_unavailable',
  'internal'
]);

const SAFE_CHAT_FAILURES = new Set([
  'conversation_lookup_failed',
  'message_history_lookup_failed',
  'financial_context_lookup_failed',
  'conversation_create_failed',
  'message_save_failed',
  'consent_lookup_failed',
  'consent_save_failed',
]);

async function hasFinancialConsent(db, userId) {
  const result = await db.from('movo_ai_financial_consent').select('user_id').eq('user_id', userId).maybeSingle();
  if (result.error) throw new Error('consent_lookup_failed');
  return result.data?.user_id === userId;
}

function classifyUpstreamErrorCode(payload) {
  const candidate = payload?.error?.code;
  if (typeof candidate !== 'string') return 'unclassified';
  const normalized = candidate.toLowerCase();
  return SAFE_UPSTREAM_ERROR_CODES.has(normalized) ? normalized : 'unclassified';
}

function safeRetryAfterSeconds(value) {
  if (value === null || value === undefined || String(value).trim() === '') return null;
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 1) return null;
  return Math.min(600, Math.ceil(parsed));
}

function extractReply(data) {
  const candidates = [
    data?.reply, data?.text, data?.response, data?.message,
    data?.message?.content, data?.message?.text, data?.message?.body,
    data?.data?.reply, data?.data?.text, data?.data?.response,
    data?.data?.message?.content, data?.data?.message?.text,
    data?.assistant?.content, data?.data?.assistant?.content
  ];
  const found = candidates.find((v) => typeof v === 'string' && v.trim());
  return found ? safeText(found, MAX_RESPONSE_CHARS) : '';
}

function createUserClient(url, anonKey, token) {
  return createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { headers: { Authorization: 'Bearer ' + token, 'X-Client-Info': 'movo-nasrinai-proxy' } }
  });
}

module.exports = async function handler(req, res) {
  res.setHeader('Vary', 'Origin');
  res.setHeader('Cache-Control', 'no-store, private');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
  if (!allowedOrigin(req)) return json(res, 403, { error: 'origin_not_allowed' });
  if (!['GET', 'POST'].includes(req.method)) {
    res.setHeader('Allow', 'GET, POST');
    return json(res, 405, { error: 'method_not_allowed' });
  }
  const authHeader = String(req.headers.authorization || '');
  const match = /^Bearer ([\w.-]{20,4096})$/.exec(authHeader);
  if (!match) return json(res, 401, { error: 'sign_in_required' });
  // Reporting existing content is not a new AI request: no AI consent or paid plan needed.
  if (req.method === 'POST' && req.body?.action === 'report') {
    if (Number(req.headers['content-length'] || 0) > 2048 || Buffer.byteLength(JSON.stringify(req.body)) > 2048) return json(res, 413, { error: 'payload_too_large' });
    const result = await submitAIReport(req.body, () => clients(req), process.env.MOVO_AI_REPORTS_ENABLED === 'true');
    return json(res, result.status, result.body);
  }
  const updateConsent = req.method === 'POST' && req.body?.action === 'consent';
  const readConsent = req.method === 'GET' && req.query?.consent === '1';
  if (updateConsent && (Number(req.headers['content-length'] || 0) > 1024 || Buffer.byteLength(JSON.stringify(req.body)) > 1024))
    return json(res, 413, { error: 'payload_too_large' });
  if (updateConsent && typeof req.body.accepted !== 'boolean') return json(res, 400, { error: 'invalid_consent' });
  if (req.method === 'POST' && !updateConsent && req.body?.consent !== true) {
    return json(res, 400, { error: 'financial_context_consent_required' });
  }
  const rawMessage = req.body?.message;
  const sendChat = req.method === 'POST' && !updateConsent && req.body?.action !== 'transcribe';
  if (sendChat && typeof rawMessage === 'string' && rawMessage.trim().length > MAX_MESSAGE_CHARS) {
    return json(res, 400, { error: 'message_too_long' });
  }
  const message = safeText(rawMessage, MAX_MESSAGE_CHARS);
  if (sendChat && highRiskText(message)) return json(res, 400, { error: 'content_not_supported' });
  if (sendChat && !message) return json(res, 400, { error: 'message_required' });

  const supabaseUrl = process.env.SUPABASE_URL || process.env.REACT_APP_SUPABASE_URL;
  const anonKey = process.env.SUPABASE_ANON_KEY || process.env.REACT_APP_SUPABASE_ANON_KEY;
  const nasrinKey = String(process.env.NASRINAI_API_KEY || '').trim();
  const nasrinBase = String(process.env.NASRINAI_BASE_URL || DEFAULT_NASRINAI_URL).replace(/\/+$/, '');
  if (!supabaseUrl || !anonKey) {
    return json(res, 503, { error: 'movo_auth_not_configured', message: 'MOVO sign-in is not configured on the server.' });
  }
  // OpenRouter is MOVO's fallback AI provider (api/nasrinai/openrouter-fallback.cjs): chat still works with only it.
  const fallbackReady = openRouterConfigured();
  if (req.method === 'POST' && !updateConsent && !nasrinKey && !fallbackReady) {
    return json(res, 503, {
      error: 'nasrinai_not_configured',
      message: 'NasrinAI is temporarily unavailable. Please contact support.'
    });
  }

  try {
    const token = match[1];
    const db = createUserClient(supabaseUrl, anonKey, token);
    const { data: authData, error: authError } = await activeSession(db, token);
    if (authError || !authData?.user?.id) return json(res, 401, { error: 'invalid_session' });
    const userId = authData.user.id;
    const hasConsent = () => hasFinancialConsent(db, userId);
    if (readConsent) return json(res, 200, { accepted: await hasConsent() });
    if (updateConsent) {
      const { accepted } = req.body;
      const table = db.from('movo_ai_financial_consent');
      const result = accepted
        ? await table.upsert({ user_id: userId }, { onConflict: 'user_id', ignoreDuplicates: true })
        : await table.delete().eq('user_id', userId);
      if (result.error) throw new Error('consent_save_failed');
      return json(res, 200, { accepted });
    }
    if (req.method === 'POST') {
      if (!(await hasPlan(db, userId))) return json(res, 403, { error: 'pro_required' });
      if (!(await hasConsent())) return json(res, 403, { error: 'financial_context_consent_required' });
    }

    // Audio is transient. Use the existing server-only OpenRouter fallback when
    // NasrinAI cannot transcribe, with no finance records or user IDs attached.
    if (req.method === 'POST' && req.body?.action === 'transcribe') {
      const encoded = typeof req.body?.audioBase64 === 'string' ? req.body.audioBase64 : '';
      const mime = typeof req.body?.mime === 'string' && /^audio\/(webm|mp4|ogg|wav|mpeg)(;|$)/i.test(req.body.mime) ? req.body.mime.split(';')[0].toLowerCase() : '';
      if (!mime || !encoded || encoded.length > 3_200_000 || !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) {
        return json(res, 400, { error: 'invalid_audio' });
      }
      const audio = Buffer.from(encoded, 'base64');
      if (!audio.length || audio.length > 2_400_000) return json(res, 413, { error: 'audio_too_large' });
      if (audio.toString('base64') !== encoded) return json(res, 400, { error: 'invalid_audio' });
      const result = await transcribeAudio({ audio, mime, nasrinKey, nasrinBase, hasConsent, actor:userId });
      if (result.error === 'financial_context_consent_required') return json(res, 403, { error: result.error });
      if (result.error) return json(res, result.error === 'transcription_busy' ? 429 : 502, { error: result.error });
      if (!(await hasConsent())) return json(res, 403, { error: 'financial_context_consent_required' });
      return json(res, 200, { text: safeText(result.text, MAX_MESSAGE_CHARS) });
    }

    if (req.method === 'GET') {
      if (req.query?.history === '1') {
        const offset = pageOffset(req.query.offset);
        if (offset === null) return json(res, 400, { error: 'invalid_history_offset' });
        const page = await db.from('movo_ai_conversations').select('id,user_id,title,updated_at')
          .eq('user_id', userId).order('updated_at', { ascending: false }).order('id', { ascending: false })
          .range(offset, offset + HISTORY_PAGE_SIZE);
        if (page.error) throw new Error('conversation_lookup_failed');
        const rows = page.data || [];
        if (rows.some(row => row?.user_id !== userId)) throw new Error('conversation_lookup_failed');
        return json(res, 200, {
          conversations: rows.slice(0, HISTORY_PAGE_SIZE).map(({ id, title, updated_at }) => ({ id, title, updatedAt: updated_at })),
          nextOffset: rows.length > HISTORY_PAGE_SIZE ? offset + HISTORY_PAGE_SIZE : null,
        });
      }
      const requested = safeText(req.query?.conversationId, 64);
      const offset = pageOffset(req.query?.messageOffset);
      if (offset === null) return json(res, 400, { error: 'invalid_history_offset' });
      let query = db.from('movo_ai_conversations')
        .select('id,user_id,title,created_at,updated_at')
        .eq('user_id', userId);
      if (requested) query = query.eq('id', requested);
      else query = query.order('updated_at', { ascending: false }).limit(1);
      const conversationResult = await query.maybeSingle();
      if (conversationResult.error) throw new Error('conversation_lookup_failed');
      const conversation = conversationResult.data;
      if (conversation && (conversation.user_id !== userId || (requested && conversation.id !== requested))) {
        return json(res, 404, { error: 'conversation_not_found' });
      }
      if (!conversation && requested) return json(res, 404, { error: 'conversation_not_found' });
      if (!conversation) return json(res, 200, { conversationId: null, title: null, messages: [] });
      const messagesResult = await db.from('movo_ai_messages')
        .select(process.env.MOVO_AI_REPORTS_ENABLED === 'true' ? 'id,user_id,conversation_id,role,content,created_at,server_generated' : 'id,user_id,conversation_id,role,content,created_at')
        .eq('user_id', userId).eq('conversation_id', conversation.id)
        .order('created_at', { ascending: false }).order('id', { ascending: false })
        .range(offset, offset + MESSAGE_PAGE_SIZE);
      if (messagesResult.error) throw new Error('message_history_lookup_failed');
      const rows = messagesResult.data || [];
      if (rows.some(row => row?.user_id !== userId || row.conversation_id !== conversation.id)) {
        throw new Error('message_history_lookup_failed');
      }
      return json(res, 200, {
        conversationId: conversation.id,
        title: conversation.title,
        messages: rows.slice(0, MESSAGE_PAGE_SIZE).reverse().map(historyMessage),
        nextMessageOffset: rows.length > MESSAGE_PAGE_SIZE ? offset + MESSAGE_PAGE_SIZE : null,
      });
    }

    // Check reporting eligibility before collecting financial context or contacting either provider.
    const reporting = process.env.MOVO_AI_REPORTS_ENABLED === 'true';
    const verified = reporting ? await clients(req) : null;
    if (reporting && (verified.error || !verified.verified || verified.userId !== userId)) {
      return json(res, 403, { error: 'verified_account_required' });
    }

    const requestedConversationId = safeText(req.body?.conversationId, 64);
    let conversation = null;
    if (requestedConversationId) {
      const found = await db.from('movo_ai_conversations')
        .select('id,user_id,title')
        .eq('id', requestedConversationId).eq('user_id', userId).maybeSingle();
      if (found.error) throw new Error('conversation_lookup_failed');
      conversation = found.data;
      if (conversation?.user_id !== userId || conversation.id !== requestedConversationId) {
        return json(res, 404, { error: 'conversation_not_found' });
      }
    }

    const [accountResult, transactionResult, budgetResult] = await Promise.all([
      db.from('financial_accounts')
        .select('user_id,id,name,account_type,currency,opening_balance,is_archived')
        .eq('user_id', userId)
        .order('display_order', { ascending: true }).limit(50),
      db.from('transactions')
        .select('user_id,account_id,transaction_type,amount,currency,merchant,category,occurred_at')
        .eq('user_id', userId)
        .order('occurred_at', { ascending: false }).limit(250),
      db.from('budgets')
        .select('user_id,category,monthly_limit,currency,starts_on,is_active')
        .eq('user_id', userId).eq('is_active', true)
        .order('starts_on', { ascending: false }).limit(50)
    ]);
    if ([accountResult, transactionResult, budgetResult].some(result =>
      result.error || !Array.isArray(result.data) || result.data.some(row => row?.user_id !== userId))) {
      throw new Error('financial_context_lookup_failed');
    }
    const context = buildFinancialContext({
      accounts: accountResult.data || [],
      transactions: selectRelevantTransactions(transactionResult.data || [], message, accountResult.data || []),
      budgets: budgetResult.data || []
    });

    // Never attach an upstream conversation ID. The upstream receives the
    // current question and bounded finance context through its enforced MOVO
    // scope, with no prior provider conversation history.
    const voiceMode = req.body?.voiceMode === true;
    // Permit a fallback only for availability failures, never for scope or permission denials.
    const askNasrinAI = async () => {
      if (!nasrinKey) return { fail: { status: 503, body: { error: 'nasrinai_not_configured', message: 'NasrinAI is temporarily unavailable. Please contact support.' } } };
      const upstreamBody = buildUpstreamBody(message, context);
      if (voiceMode) Object.assign(upstreamBody, { stream: true, voice: true, speak_voice: 'openai:cedar' });
      const upstreamStartedAt = Date.now();
      let upstream;
      let responseText = '';
      let payload = null;
      try {
        upstream = await fetch(nasrinBase + '/v1/chat', {
          method: 'POST',
          headers: {
            Authorization: 'Bearer ' + nasrinKey,
            'Content-Type': 'application/json',
            Accept: voiceMode ? 'application/x-ndjson' : 'application/json',
            'X-Client-Info': voiceMode ? 'movo-financial-voice' : 'movo-financial-copilot'
          },
          body: JSON.stringify(upstreamBody),
          signal: AbortSignal.timeout(25000)
        });
        const upstreamLength = Number(upstream.headers?.get?.('content-length') || 0);
        if (voiceMode && upstreamLength > 10_500_000) return { noFallback: true, fail: { status: 502, body: { error: 'voice_reply_too_large' } } };
        responseText = await upstream.text();
        if (voiceMode && responseText.length > 10_500_000) return { noFallback: true, fail: { status: 502, body: { error: 'voice_reply_too_large' } } };
        if (voiceMode && upstream.ok) {
          const { done, audioParts, hasError } = parseVoiceResponse(responseText);
          if (hasError) payload = { error: { code: 'voice_reply_failed' } };
          else if (done) payload = { ...done, audioParts };
        } else {
          try { payload = responseText ? JSON.parse(responseText) : null; } catch { payload = null; }
        }
      } catch (error) {
        const timeout = error?.name === 'TimeoutError' || error?.name === 'AbortError';
        console.error('[movo-nasrinai-upstream]', timeout ? 'timeout' : 'network_error');
        return { fail: { status: 502, body: {
          error: timeout ? 'nasrinai_timeout' : 'nasrinai_unreachable',
          message: timeout
            ? 'NasrinAI took too long to respond. Please try again.'
            : 'MOVO could not connect to NasrinAI. Please try again shortly.'
        } } };
      }
      const elapsedMs = Date.now() - upstreamStartedAt;
      if (!upstream.ok) {
        // Log only status, a strict allowlisted application error code, retry
        // metadata and latency. Never log prompts, financial context, keys,
        // provider messages, response bodies, or arbitrary upstream error fields.
        const upstreamErrorCode = classifyUpstreamErrorCode(payload);
        const retryAfterSeconds = safeRetryAfterSeconds(upstream.headers?.get?.('retry-after'));
        console.error(
          '[movo-nasrinai-upstream]',
          'http_' + upstream.status,
          'error_code_' + upstreamErrorCode,
          'key_format_' + classifyNasrinAIKeyFormat(nasrinKey),
          ...(retryAfterSeconds ? ['retry_after_seconds_' + retryAfterSeconds] : []),
          'latency_ms_' + elapsedMs
        );
        // Only transient failures may trigger a second provider handoff.
        const noFallback = ![429, 500, 502, 503, 504].includes(upstream.status) ||
          ['budget_reached', 'budget_reconciliation_conflict', 'budget_reconciliation_unavailable',
            'forbidden', 'unauthenticated', 'invalid_request', 'invalid_context', 'invalid_context_scope'].includes(upstreamErrorCode);
        if (upstream.status === 401 || upstream.status === 403) {
          return { noFallback, fail: { status: 502, body: { error: 'nasrinai_auth_rejected', message: 'MOVO could not authenticate with NasrinAI. Please contact support.' } } };
        }
        if (upstream.status === 429) {
          return { noFallback, fail: { status: 429, retryAfterSeconds, body: { error: 'nasrinai_rate_limited', message: 'NasrinAI is temporarily busy. Please try again shortly.' } } };
        }
        if (upstream.status === 400 || upstream.status === 413 || upstream.status === 422) {
          return { noFallback, fail: { status: 502, body: { error: 'nasrinai_request_rejected', message: 'NasrinAI rejected the request format. The issue has been recorded for troubleshooting.' } } };
        }
        return { noFallback, fail: { status: 502, body: { error: 'nasrinai_request_failed', message: 'NasrinAI could not answer right now. Please try again shortly.' } } };
      }
      if (!payload || typeof payload !== 'object') {
        console.error('[movo-nasrinai-upstream]', 'invalid_json_response', 'http_' + upstream.status, 'latency_ms_' + elapsedMs);
        return { noFallback: true, fail: { status: 502, body: { error: 'invalid_nasrinai_response', message: 'NasrinAI returned an unreadable response.' } } };
      }
      if (!hasConfirmedMovoScope(payload)) {
        console.error('[movo-nasrinai-upstream]', 'scope_unconfirmed', 'http_' + upstream.status, 'latency_ms_' + elapsedMs);
        return { noFallback: true, fail: { status: 502, body: {
          error: 'nasrinai_scope_unconfirmed',
          message: 'MOVO could not verify isolated context processing by NasrinAI. No reply was accepted; please try again later.'
        } } };
      }
      const reply = extractReply(payload);
      if (!reply) {
        console.error('[movo-nasrinai-upstream]', 'missing_reply', 'http_' + upstream.status, 'latency_ms_' + elapsedMs);
        return { noFallback: true, fail: { status: 502, body: { error: 'invalid_nasrinai_response', message: 'NasrinAI returned an unreadable response.' } } };
      }
      console.info('[movo-nasrinai-upstream]', 'success', 'latency_ms_' + elapsedMs);
      return { reply, audioParts: voiceMode && Array.isArray(payload.audioParts) ? payload.audioParts : undefined };
    };

    // Consent can change while the financial snapshot loads or during the first provider request.
    if (!(await hasConsent())) return json(res, 403, { error: 'financial_context_consent_required' });
    let answer = await askNasrinAI();
    if (answer.fail && !answer.noFallback && fallbackReady) {
      if (nasrinKey && !(await hasConsent())) return json(res, 403, { error: 'financial_context_consent_required' });
      // Same question, same bounded context; text only (voice mode then speaks it with the device voice).
      const settle = await reserveAI(userId,'chat');
      if (!settle) return json(res,429,{ error:'nasrinai_rate_limited' });
      if (!(await hasConsent())) return json(res,403,{ error:'financial_context_consent_required' });
      const fallback = await askOpenRouter({ message, contextJson: buildContextPayload(context), settle });
      if (fallback.reply) answer = { reply: safeText(fallback.reply, MAX_RESPONSE_CHARS) };
    }
    if (answer.fail || !answer.reply) {
      const fail = answer.fail || { status: 502, body: { error: 'invalid_nasrinai_response', message: 'NasrinAI returned an unreadable response.' } };
      if (fail.retryAfterSeconds) res.setHeader('Retry-After', String(fail.retryAfterSeconds));
      return json(res, fail.status, fail.body);
    }
    const reply = answer.reply;
    if (highRiskText(reply)) return json(res, 422, { error: 'content_not_supported' });
    // A user may have revoked access on a different device during inference.
    if (!(await hasConsent())) return json(res, 403, { error: 'financial_context_consent_required' });
    if (reporting) {
      const { data, error } = await verified.admin.rpc('movo_save_reportable_ai_turn', {
        p_actor: userId, p_conversation: conversation?.id || null, p_prompt: message, p_reply: reply,
      });
      if (error || !verifiedTurn(data, conversation?.id, message, reply)) {
        return json(res, 409, { error: 'reportable_turn_unavailable' });
      }
      return json(res, 200, { conversationId: data.conversationId, title: data.title, reply, messages: data.messages.map(historyMessage),
        ...(answer.audioParts ? { audioParts: answer.audioParts } : {}), privacy: { scope: 'current_user_only', dataShared: 'minimum_financial_context' } });
    }
    if (!conversation) {
      const title = message.replace(/\s+/g, ' ').slice(0, 80) || 'New conversation';
      const created = await db.from('movo_ai_conversations')
        .insert({ user_id: userId, title }).select('id,user_id,title').single();
      if (created.error || created.data?.user_id !== userId || !created.data.id) throw new Error('conversation_create_failed');
      conversation = created.data;
    }
    // Insert a completed turn in a single statement so a failed write cannot leave half a turn.
    const now = Date.now();
    const turn = await db.from('movo_ai_messages').insert([
      { conversation_id: conversation.id, user_id: userId, role: 'user', content: message, created_at: new Date(now - 1).toISOString() },
      { conversation_id: conversation.id, user_id: userId, role: 'assistant', content: reply, created_at: new Date(now).toISOString() },
    ]).select('id,role,content,created_at');
    if (turn.error) {
      if (!requestedConversationId) {
        const cleanup = await db.from('movo_ai_conversations')
          .delete().eq('id', conversation.id).eq('user_id', userId);
        if (cleanup.error) console.error('[movo-nasrinai-chat]', 'empty_conversation_cleanup_failed');
      }
      throw new Error('message_save_failed');
    }
    // The messages are already saved. Returning a retryable error here could duplicate the turn.
    const updatedAt = new Date(now).toISOString();
    try {
      const conversationUpdate = await db.from('movo_ai_conversations')
        .update({ updated_at: updatedAt }).eq('id', conversation.id).eq('user_id', userId).lt('updated_at', updatedAt);
      if (conversationUpdate.error) throw new Error('conversation_update_failed');
    } catch { console.error('[movo-nasrinai-chat]', 'conversation_update_failed'); }

    return json(res, 200, {
      conversationId: conversation.id,
      title: conversation.title,
      reply,
      messages: (turn.data || []).map(historyMessage),
      ...(answer.audioParts ? { audioParts: answer.audioParts } : {}),
      privacy: { scope: 'current_user_only', dataShared: 'minimum_financial_context' }
    });
  } catch (error) {
    // Intentionally log only a stable code, never the prompt, token, or records.
    const code = SAFE_CHAT_FAILURES.has(error?.message) ? error.message : 'request_failed';
    console.error('[movo-nasrinai-chat]', code);
    return json(res, 500, { error: 'chat_request_failed', message: 'The chat request failed. Please try again.' });
  }
};

module.exports.buildFinancialContext = buildFinancialContext;
module.exports.selectRelevantTransactions = selectRelevantTransactions;
module.exports.buildUpstreamBody = buildUpstreamBody;
module.exports.buildContextPayload = buildContextPayload;
module.exports.hasConfirmedMovoScope = hasConfirmedMovoScope;
module.exports.classifyUpstreamErrorCode = classifyUpstreamErrorCode;
module.exports.safeRetryAfterSeconds = safeRetryAfterSeconds;
module.exports.extractReply = extractReply;
module.exports.allowedOrigin = allowedOrigin;
