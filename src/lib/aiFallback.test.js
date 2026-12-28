'use strict';
jest.mock('../../api/lib/aiBudget',()=>({reserveAI:async (...args)=>mockReserve(...args)}));
const mockReserve=jest.fn();
beforeEach(()=>{mockReserve.mockResolvedValue(async()=>true);});

// These route fixtures supply a matching live Auth row. Rejection paths use
// the real PostgREST builder adapter in activeSession.test.js.
jest.mock('../../api/_lib/sessionProbe', () => async (db, token, owner) => ({ owner, session: 'a'.repeat(64) }));


// MOVO's fallback AI provider (api/nasrinai/openrouter-fallback.cjs) through the real chat route.
jest.mock('@supabase/supabase-js', () => ({ createClient: (...args) => mockCreateClient(...args) }));
jest.mock('../../api/lib/planAccess', () => ({ hasPlan: async () => true }));

const USER = '11111111-1111-4111-8111-111111111111';
let mockCreateClient;
let saved;
const fakeDb = (hasConsent = () => true, consentOwner = USER, accountOwner = USER) => {
  const rows = {
    financial_accounts: [{ user_id: accountOwner, id: 'a1', name: 'Main', account_type: 'bank', currency: 'PHP', opening_balance: 1000, is_archived: false }],
    transactions: [{ user_id: USER, account_id: 'a1', transaction_type: 'expense', amount: 120, currency: 'PHP', merchant: 'Groceries', category: 'Food', occurred_at: '2026-11-01T00:00:00Z' }],
    budgets: [],
  };
  const builder = (table) => {
    const state = { table, op: 'select', payload: null };
    const result = () => {
      if (state.op === 'insert') {
        saved.push({ table, payload: state.payload });
        const data = table === 'movo_ai_conversations'
          ? { id: 'conv-1', user_id: USER, title: 'Hi' }
          : state.payload.map((item, index) => ({ ...item, id: `message-${index}` }));
        return { data, error: null };
      }
      if (state.op === 'delete') { saved.push({ table, deleted: true }); return { data: null, error: null }; }
      if (state.op === 'update') return { data: null, error: null };
      if (table === 'movo_ai_financial_consent') return { data: hasConsent() ? { user_id: consentOwner } : null };
      return { data: rows[table] || [], error: null };
    };
    const b = {
      select: () => b, eq: () => b, order: () => b, limit: () => b, lt: () => b,
      insert: (payload) => { state.op = 'insert'; state.payload = payload; return b; },
      update: () => { state.op = 'update'; return b; },
      delete: () => { state.op = 'delete'; return b; },
      single: async () => result(), maybeSingle: async () => result(),
      then: (resolve, reject) => Promise.resolve(result()).then(resolve, reject),
    };
    return b;
  };
  return { auth: { getUser: async () => ({ data: { user: { id: USER, email: 'person@example.com' } }, error: null }) }, from: builder };
};

// jsdom lacks AbortSignal.timeout (Node on Vercel has it).
if (typeof AbortSignal.timeout !== 'function') AbortSignal.timeout = () => new AbortController().signal;
const handler = require('../../api/nasrinai/chat');
const response = () => ({ statusCode: 200, headers: {}, body: '', status(c) { this.statusCode = c; return this; }, setHeader(n, v) { this.headers[n.toLowerCase()] = v; return this; }, end(b) { this.body = b || ''; return this; } });
const ask = async (body = {}) => { const res = response(); await handler({ method: 'POST', headers: { authorization: 'Bearer abcdefghijklmnopqrstuvwxyz' }, body: { message: 'How much did I spend on food?', consent: true, ...body } }, res); return { status: res.statusCode, body: JSON.parse(res.body || '{}'), headers: res.headers }; };
const reply = (data, ok = true, status = 200) => ({ ok, status, headers: { get: () => null }, text: async () => JSON.stringify(data), json: async () => data });
const env = { ...process.env };

beforeEach(() => {
  saved = [];
  mockCreateClient = () => fakeDb();
  Object.assign(process.env, { SUPABASE_URL: 'https://example.supabase.co', SUPABASE_ANON_KEY: 'public-test-key', NASRINAI_API_KEY: 'nsr_test_key_123456789', OPENROUTER_API_KEY: 'sk-or-v1-' + 'a'.repeat(40) });
  // This fixture models legacy writes. reportsFixture supplies the verified
  // actor and service RPCs for the separate reporting-on cases.
  process.env.MOVO_AI_REPORTS_ENABLED = 'false';
  delete process.env.OPENROUTER_MODEL;
  jest.spyOn(console, 'error').mockImplementation(() => {});
  jest.spyOn(console, 'info').mockImplementation(() => {});
});
afterEach(() => { process.env = { ...env }; delete global.fetch; jest.restoreAllMocks(); });

test('when NasrinAI fails, OpenRouter answers with the same bounded context and the turn is saved', async () => {
  global.fetch = jest.fn(async (url) => String(url).includes('openrouter.ai')
    ? reply({ choices: [{ message: { content: 'You spent ₱120 on Food.' } }] })
    : reply({ error: { code: 'service_unavailable' } }, false, 503));
  const result = await ask();
  expect(result.status).toBe(200);
  expect(result.body.reply).toBe('You spent ₱120 on Food.');
  const writes = saved.filter(s => s.table === 'movo_ai_messages');
  expect(writes).toHaveLength(1);
  expect(writes[0].payload.map(item => item.role)).toEqual(['user', 'assistant']);
  const [url, init] = global.fetch.mock.calls.find(([u]) => String(u).includes('openrouter.ai'));
  expect(url).toBe('https://openrouter.ai/api/v1/chat/completions');
  const sent = JSON.parse(init.body);
  expect(sent.provider).toEqual({ data_collection: 'deny', max_price:{prompt:1,completion:3} });
  expect(mockReserve).toHaveBeenCalledWith(USER,'chat');
  expect(sent.model).toBe('openrouter/auto');
  expect(sent.user).toBeUndefined();
  const text = init.body;
  expect(text).not.toContain(USER);
  expect(text).not.toContain('person@example.com');
  expect(text).toContain('Groceries');
  expect(init.headers.Authorization).toBe('Bearer sk-or-v1-' + 'a'.repeat(40));
});

test('NasrinAI stays first: a good NasrinAI reply never calls OpenRouter', async () => {
  global.fetch = jest.fn(async () => reply({ context_scope: 'movo', reply: 'From NasrinAI.' }));
  const result = await ask();
  expect(result.body.reply).toBe('From NasrinAI.');
  expect(global.fetch.mock.calls.some(([u]) => String(u).includes('openrouter.ai'))).toBe(false);
});

test('revocation while loading context prevents the first provider handoff', async () => {
  let consentReads = 0;
  mockCreateClient = () => fakeDb(() => ++consentReads === 1);
  global.fetch = jest.fn(async () => reply({ context_scope: 'movo', reply: 'Unexpected reply.' }));
  const result = await ask();
  expect(result).toMatchObject({ status: 403, body: { error: 'financial_context_consent_required' } });
  expect(global.fetch).not.toHaveBeenCalled();
  expect(saved).toEqual([]);
});

test('revocation during the first provider call prevents the fallback handoff', async () => {
  let accepted = true;
  mockCreateClient = () => fakeDb(() => accepted);
  global.fetch = jest.fn(async () => {
    accepted = false;
    return reply({ error: { code: 'service_unavailable' } }, false, 503);
  });
  const result = await ask();
  expect(result).toMatchObject({ status: 403, body: { error: 'financial_context_consent_required' } });
  expect(global.fetch).toHaveBeenCalledTimes(1);
  expect(saved).toEqual([]);
});

test('chat works with only OpenRouter configured', async () => {
  delete process.env.NASRINAI_API_KEY;
  global.fetch = jest.fn(async () => reply({ choices: [{ message: { content: 'Fallback only.' } }] }));
  const result = await ask();
  expect(result.status).toBe(200);
  expect(result.body.reply).toBe('Fallback only.');
  expect(global.fetch).toHaveBeenCalledTimes(1);
});

test('a reached NasrinAI budget is not bypassed through the fallback', async () => {
  global.fetch = jest.fn(async () => reply({ error: { code: 'budget_reached' } }, false, 402));
  const result = await ask();
  expect(result.status).toBe(502);
  expect(global.fetch.mock.calls.some(([u]) => String(u).includes('openrouter.ai'))).toBe(false);
});

test('when both providers fail, returns the original error without writing a conversation', async () => {
  global.fetch = jest.fn(async (url) => String(url).includes('openrouter.ai') ? reply({ error: 'down' }, false, 500) : reply({}, false, 429));
  const result = await ask();
  expect(result.status).toBe(429);
  expect(result.body.error).toBe('nasrinai_rate_limited');
  expect(saved).toEqual([]);
});

test('without a valid OpenRouter key nothing extra is called', async () => {
  process.env.OPENROUTER_API_KEY = 'not-a-key';
  global.fetch = jest.fn(async () => reply({}, false, 500));
  const result = await ask();
  expect(result.status).toBe(502);
  expect(global.fetch).toHaveBeenCalledTimes(1);
});

test.each(['primary', 'fallback'])('consent withdrawn during a successful %s reply prevents disclosure and saving', async provider => {
  let consent = true;
  mockCreateClient = () => fakeDb(() => consent);
  global.fetch = jest.fn(async url => {
    if (provider === 'fallback' && !url.includes('openrouter.ai')) return reply({}, false, 503);
    consent = false;
    return reply({ context_scope: 'movo', reply: 'Sensitive', choices: [{ message: { content: 'Sensitive' } }] });
  });
  const result = await ask();
  expect(result).toMatchObject({ status: 403, body: { error: 'financial_context_consent_required' } });
  expect(JSON.stringify(result)).not.toContain('Sensitive');
  expect(saved).toEqual([]);
});

const questionId = '11111111-1111-4111-8111-111111111112';
const answerId = '11111111-1111-4111-8111-111111111113';
const conversationId = '11111111-1111-4111-8111-111111111114';
const reportId = '11111111-1111-4111-8111-111111111115';

function reportsFixture({ verified = true, malformed = false } = {}) {
  process.env.MOVO_AI_REPORTS_ENABLED = 'true';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'fictional-service-key';
  const rpc = jest.fn(async (name, args) => {
    if (name === 'movo_report_ai_message') return { data: { ok: true, reportId } };
    return { data: { conversationId, title: 'Synthetic', messages: [
      { id: questionId, role: 'user', content: args.p_prompt, server_generated: false },
      { id: answerId, role: 'assistant', content: args.p_reply, server_generated: !malformed },
    ] } };
  });
  const user = fakeDb();
  if (verified) user.auth.getUser = async () => ({ data: { user: { id: USER, email_confirmed_at: '2026-01-01' } } });
  mockCreateClient = (_, key) => key === 'fictional-service-key' ? { rpc } : user;
  global.fetch = jest.fn(async () => reply({ context_scope: 'movo', reply: 'Synthetic answer' }));
  return rpc;
}

test('reporting requires a verified account before sending any provider request', async () => {
  const rpc = reportsFixture({ verified: false });
  expect((await ask()).status).toBe(403);
  expect(global.fetch).not.toHaveBeenCalled();
  expect(rpc).not.toHaveBeenCalled();
});

test('an assistant reply without confirmed server provenance cannot be released as reportable', async () => {
  const rpc = reportsFixture({ malformed: true });
  const result = await ask();
  expect(result).toMatchObject({ status: 409, body: { error: 'reportable_turn_unavailable' } });
  expect(result.body.reply).toBeUndefined();
  expect(rpc).toHaveBeenCalledTimes(1);
  expect(saved).toEqual([]);
});

test('a consent row for a different user cannot authorize a provider request', async () => {
  mockCreateClient = () => fakeDb(() => true, 'another-user');
  global.fetch = jest.fn(async () => reply({ context_scope: 'movo', reply: 'Synthetic answer' }));
  expect((await ask()).status).toBe(403);
  expect(global.fetch).not.toHaveBeenCalled();
  expect(saved).toEqual([]);
});

test.each(['missing RPC', 'array identifier'])('reporting fails closed on %s without a legacy write', async failure => {
  const rpc = reportsFixture();
  if (failure === 'missing RPC') rpc.mockResolvedValueOnce({ error: { code: 'PGRST202' } });
  else {
    const respond = rpc.getMockImplementation();
    rpc.mockImplementationOnce(async (...args) => {
      const result = await respond(...args);
      result.data.messages[1].id = [answerId];
      return result;
    });
  }
  const result = await ask();
  expect(result).toMatchObject({ status: 409, body: { error: 'reportable_turn_unavailable' } });
  expect(result.body.reply).toBeUndefined();
  expect(saved).toEqual([]);
});

test('verified reply can be reported by reference without a new provider call, plan or consent', async () => {
  const rpc = reportsFixture();
  const result = await ask();
  expect(result.status).toBe(200);
  expect(result.body.messages[0].reportable).toBeUndefined();
  expect(result.body.messages[1]).toMatchObject({ id: answerId, reportable: true });
  delete process.env.NASRINAI_API_KEY;
  delete process.env.OPENROUTER_API_KEY;
  const report = await ask({ action: 'report', messageId: answerId, reason: 'privacy', consent: false, userId: 'another' });
  expect(report.body).toEqual({ ok: true, reportId });
  expect(rpc).toHaveBeenLastCalledWith('movo_report_ai_message', { p_actor: USER, p_message_id: answerId, p_reason: 'privacy' });
  expect(global.fetch).toHaveBeenCalledTimes(1);
  expect(saved).toEqual([]);
});

test.each([
  ['foreign outer scope', { context_scope: 'portfolio', reply: 'CANARY', data: { context_scope: 'movo' } }],
  ['foreign nested scope', { context_scope: 'movo', data: { context_scope: 'portfolio', reply: 'CANARY' } }],
  ['unscoped outer reply', { reply: 'CANARY', data: { context_scope: 'movo' } }],
  ['missing scope', { reply: 'CANARY' }],
])('fails closed without provider fallback or persistence on %s', async (_, payload) => {
  global.fetch = jest.fn(async () => reply(payload));
  const result = await ask();
  expect(result).toMatchObject({ status: 502, body: { error: 'nasrinai_scope_unconfirmed' } });
  expect(global.fetch).toHaveBeenCalledTimes(1);
  expect(saved).toEqual([]);
  expect(JSON.stringify([result, console.error.mock.calls, console.info.mock.calls])).not.toContain('CANARY');
});

test('nested scoped answer stays usable', async () => {
  global.fetch = jest.fn(async () => reply({ data: { context_scope: 'movo', reply: 'Scoped answer' } }));
  expect((await ask()).body.reply).toBe('Scoped answer');
});

test.each([401, 403, 422])('does not redispatch rejected scope or credentials (%s)', async status => {
  global.fetch = jest.fn(async () => reply({ error: { code: status === 422 ? 'invalid_context_scope' : 'forbidden' } }, false, status));
  expect((await ask()).status).toBe(502);
  expect(global.fetch).toHaveBeenCalledTimes(1);
  expect(saved).toEqual([]);
});

test('voice rejects a conflicting audio event even when the final event claims MOVO', async () => {
  global.fetch = jest.fn(async () => reply([
    { type: 'audio', data: 'QUJD', context_scope: 'portfolio' },
    { type: 'done', context_scope: 'movo', reply: 'CANARY' },
  ]));
  const result = await ask({ voiceMode: true });
  expect(result.status).toBe(502);
  expect(result.body.audioParts).toBeUndefined();
  expect(global.fetch).toHaveBeenCalledTimes(1);
  expect(saved).toEqual([]);
});

test('a foreign account row cannot reach a provider even if returned by a filtered query', async () => {
  mockCreateClient = () => fakeDb(() => true, USER, 'owner-b');
  global.fetch = jest.fn(async () => reply({ context_scope: 'movo', reply: 'Unexpected' }));
  expect((await ask()).status).toBeGreaterThanOrEqual(400);
  expect(global.fetch).not.toHaveBeenCalled();
  expect(saved).toEqual([]);
});

test('a budget denial on a server error cannot trigger a second provider', async () => {
  global.fetch = jest.fn(async () => reply({ error: { code: 'budget_reconciliation_conflict' } }, false, 503));
  expect((await ask()).status).toBe(502);
  expect(global.fetch).toHaveBeenCalledTimes(1);
  expect(saved).toEqual([]);
});

test('multiple voice completions cannot be combined into one turn', async () => {
  const done = { type: 'done', context_scope: 'movo', reply: 'CANARY' };
  global.fetch = jest.fn(async () => reply([done, done]));
  expect((await ask({ voiceMode: true })).status).toBe(502);
  expect(global.fetch).toHaveBeenCalledTimes(1);
  expect(saved).toEqual([]);
});

test('exhausted OpenRouter budget returns a stable limit without sending the prompt',async()=>{
  delete process.env.NASRINAI_API_KEY;
  global.fetch=jest.fn();
  mockReserve.mockResolvedValueOnce(null);
  expect(await ask()).toMatchObject({status:429,body:{error:'nasrinai_rate_limited'}});
  expect(global.fetch).not.toHaveBeenCalled();
  expect(saved).toHaveLength(0);
});
