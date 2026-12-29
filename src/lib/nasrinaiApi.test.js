/** @jest-environment node */
'use strict';

// These route fixtures supply a matching live Auth row. Rejection paths use
// the real PostgREST builder adapter in activeSession.test.js.
jest.mock('../../api/_lib/sessionProbe', () => async (db, token, owner) => ({ owner, session: 'a'.repeat(64) }));

const handler = require('../../api/nasrinai/chat');
const { createClient } = require('@supabase/supabase-js');

jest.mock('@supabase/supabase-js', () => ({ createClient: jest.fn() }));

function response() {
  return {
    statusCode: 200,
    headers: {},
    body: '',
    status(code) { this.statusCode = code; return this; },
    setHeader(name, value) { this.headers[name.toLowerCase()] = value; return this; },
    end(body) { this.body = body || ''; this.writableEnded = true; return this; }
  };
}

describe('MOVO NasrinAI API security boundary', () => {
  test('rejects an unapproved browser origin before doing any work', async () => {
    const res = response();
    await handler({ method: 'POST', headers: { origin: 'https://attacker.example' }, body: { message: 'hello' } }, res);
    expect(res.statusCode).toBe(403);
    expect(JSON.parse(res.body)).toEqual({ error: 'origin_not_allowed' });
  });

  test('rejects unauthenticated requests and marks responses private/non-indexable', async () => {
    const res = response();
    await handler({ method: 'GET', headers: {} }, res);
    expect(res.statusCode).toBe(401);
    expect(JSON.parse(res.body)).toEqual({ error: 'sign_in_required' });
    expect(res.headers['cache-control']).toContain('no-store');
    expect(res.headers['x-robots-tag']).toContain('noindex');
  });


  test('requires explicit financial-context consent on authenticated chat requests', async () => {
    const res = response();
    await handler({
      method: 'POST',
      headers: { authorization: 'Bearer abcdefghijklmnopqrstuvwxyz' },
      body: { message: 'Summarize my spending', consent: false }
    }, res);
    expect(res.statusCode).toBe(400);
    expect(JSON.parse(res.body)).toEqual({ error: 'financial_context_consent_required' });
  });

  test('rejects unsupported methods', async () => {
    const res = response();
    await handler({ method: 'PUT', headers: {} }, res);
    expect(res.statusCode).toBe(405);
    expect(res.headers.allow).toBe('GET, POST');
  });
});

describe('MOVO chat history reads', () => {
  const headers = { authorization: 'Bearer abcdefghijklmnopqrstuvwxyz' };
  let env;
  let db;
  const query = () => ({
    select: jest.fn().mockReturnThis(), eq: jest.fn().mockReturnThis(), order: jest.fn().mockReturnThis(),
    range: jest.fn(), maybeSingle: jest.fn(),
  });

  beforeEach(() => {
    env = process.env;
    process.env = { ...env, SUPABASE_URL: 'https://example.supabase.co', SUPABASE_ANON_KEY: 'anon', NASRINAI_API_KEY: '', MOVO_AI_REPORTS_ENABLED: 'false' };
    db = { auth: { getUser: jest.fn().mockResolvedValue({ data: { user: { id: 'owner-1' } } }) }, from: jest.fn() };
    createClient.mockReturnValue(db);
  });

  afterEach(() => { process.env = env; jest.clearAllMocks(); });

  test('unexpected errors log a fixed code without provider text', async () => {
    db.auth.getUser.mockRejectedValueOnce(new Error('SYNTHETIC_PRIVATE_PROVIDER_TEXT'));
    const log = jest.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const res = response();
      await handler({ method: 'GET', headers, query: { history: '1' } }, res);
      expect(res.statusCode).toBe(500);
      expect(log.mock.calls).toEqual([['[movo-nasrinai-chat]', 'request_failed']]);
      expect(res.body).not.toContain('SYNTHETIC_PRIVATE_PROVIDER_TEXT');
    } finally { log.mockRestore(); }
  });

  test('the verified owner can grant and revoke consent without a model key or paid plan', async () => {
    let granted = false;
    const consent = {
      ...query(),
      upsert: jest.fn(async () => { granted = true; return {}; }),
      delete: jest.fn().mockReturnThis(),
    };
    consent.eq.mockImplementation(function () {
      if (this.delete.mock.calls.length) granted = false;
      return this;
    });
    consent.maybeSingle.mockImplementation(async () => ({ data: granted ? { user_id: 'owner-1' } : null }));
    db.from.mockReturnValue(consent);
    const set = async accepted => {
      const res = response();
      await handler({ method: 'POST', headers, body: { action: 'consent', accepted, user_id: 'another-owner' } }, res);
      expect(res.statusCode).toBe(200);
      expect(JSON.parse(res.body)).toEqual({ accepted });
    };
    await set(true);
    expect(consent.upsert).toHaveBeenCalledWith({ user_id: 'owner-1' }, { onConflict: 'user_id', ignoreDuplicates: true });
    const res = response();
    await handler({ method: 'GET', headers, query: { consent: '1' } }, res);
    expect(JSON.parse(res.body)).toEqual({ accepted: true });
    await set(false);
    expect(consent.delete).toHaveBeenCalledTimes(1);
    expect(consent.eq).toHaveBeenLastCalledWith('user_id', 'owner-1');
  });

  test('a client flag cannot replace the current owner’s server consent', async () => {
    process.env.NASRINAI_API_KEY = 'test-model-key';
    db.rpc = jest.fn().mockResolvedValue({ data: { active: true, tier: 'pro', expiresAt: '2099-01-01T00:00:00Z' } });
    const consent = query();
    consent.maybeSingle.mockResolvedValue({ data: null });
    db.from.mockReturnValue(consent);
    for (const body of [{ message: 'What did I spend?', consent: true }, { action: 'transcribe', consent: true }]) {
      const res = response();
      await handler({ method: 'POST', headers, body }, res);
      expect(res.statusCode).toBe(403);
      expect(JSON.parse(res.body)).toEqual({ error: 'financial_context_consent_required' });
    }
    expect(db.from.mock.calls).toEqual([['movo_ai_financial_consent'], ['movo_ai_financial_consent']]);
    expect(consent.eq).toHaveBeenCalledWith('user_id', 'owner-1');
  });

  test('lists a bounded page of the signed-in owner’s conversations without a model key', async () => {
    const conversations = query();
    conversations.range.mockResolvedValue({ data: Array.from({ length: 26 }, (_, i) => ({
      id: `chat-${i}`, title: 'Saved chat', updated_at: '2026-11-18T00:00:00Z', user_id: 'owner-1',
    })) });
    db.from.mockReturnValue(conversations);
    const res = response();
    await handler({ method: 'GET', headers, query: { history: '1', offset: '25' } }, res);
    expect(res.statusCode).toBe(200);
    expect(conversations.eq).toHaveBeenCalledWith('user_id', 'owner-1');
    expect(conversations.range).toHaveBeenCalledWith(25, 50);
    const data = JSON.parse(res.body);
    expect(data.conversations).toHaveLength(25);
    expect(data.conversations[0]).toEqual({ id: 'chat-0', title: 'Saved chat', updatedAt: '2026-11-18T00:00:00Z' });
    expect(data.nextOffset).toBe(50);
  });

  test('cannot open a conversation that is outside the caller’s account', async () => {
    const conversations = query();
    conversations.maybeSingle.mockResolvedValue({ data: null });
    db.from.mockReturnValue(conversations);
    const res = response();
    await handler({ method: 'GET', headers, query: { conversationId: 'another-owner-chat' } }, res);
    expect(conversations.eq).toHaveBeenCalledWith('user_id', 'owner-1');
    expect(conversations.eq).toHaveBeenCalledWith('id', 'another-owner-chat');
    expect(db.from).toHaveBeenCalledTimes(1);
    expect(res.statusCode).toBe(404);
  });

  test.each([['owner-2', 'chat-1'], ['owner-1', 'chat-2']])('does not return history from %s / %s', async (owner, thread) => {
    const conversations = query();
    conversations.maybeSingle.mockResolvedValue({ data: { id: 'chat-1', user_id: 'owner-1', title: 'Saved chat' } });
    const messages = query();
    messages.range.mockResolvedValue({ data: [{ user_id: owner, conversation_id: thread, role: 'assistant', content: 'CANARY' }] });
    db.from.mockReturnValueOnce(conversations).mockReturnValueOnce(messages);
    const res = response();
    await handler({ method: 'GET', headers, query: { conversationId: 'chat-1' } }, res);
    expect(res.statusCode).toBeGreaterThanOrEqual(400);
    expect(res.body).not.toContain('CANARY');
  });

  test.each(['false', 'true'])('only verified assistant history can be reported with reporting set to %s', async flag => {
    process.env.MOVO_AI_REPORTS_ENABLED = flag;
    const conversations = query();
    conversations.maybeSingle.mockResolvedValue({ data: { id: 'chat-1', user_id: 'owner-1' } });
    const messages = query();
    const row = { user_id: 'owner-1', conversation_id: 'chat-1', role: 'assistant', content: 'Fixture' };
    messages.range.mockResolvedValue({ data: [
      { ...row, id: 'verified', server_generated: true },
      { ...row, id: 'legacy', server_generated: false },
      { ...row, id: 'prompt', role: 'user', server_generated: false },
    ] });
    db.from.mockReturnValueOnce(conversations).mockReturnValueOnce(messages);
    const res = response();
    await handler({ method: 'GET', headers, query: { conversationId: 'chat-1' } }, res);
    expect(res.statusCode).toBe(200);
    expect(messages.select.mock.calls[0][0].split(',').includes('server_generated')).toBe(flag === 'true');
    const history = JSON.parse(res.body).messages;
    expect(history).toHaveLength(3);
    expect(history.filter(message => message.reportable).map(message => message.id))
      .toEqual(flag === 'true' ? ['verified'] : []);
  });

  test('returns recent messages in chronological order and exposes another page', async () => {
    const conversations = query();
    conversations.maybeSingle.mockResolvedValue({ data: { id: 'chat-1', user_id: 'owner-1', title: 'Saved chat' } });
    const messages = query();
    messages.range.mockResolvedValue({ data: Array.from({ length: 201 }, (_, i) => ({
      id: `message-${i}`, user_id: 'owner-1', conversation_id: 'chat-1', role: 'user', content: 'Saved message', created_at: '2026-11-18T00:00:00Z',
    })) });
    db.from.mockReturnValueOnce(conversations).mockReturnValueOnce(messages);
    const res = response();
    await handler({ method: 'GET', headers, query: { conversationId: 'chat-1' } }, res);
    expect(res.statusCode).toBe(200);
    expect(messages.eq).toHaveBeenCalledWith('user_id', 'owner-1');
    expect(messages.eq).toHaveBeenCalledWith('conversation_id', 'chat-1');
    const data = JSON.parse(res.body);
    expect(data.messages).toHaveLength(200);
    expect(data.messages[0].id).toBe('message-199');
    expect(data.messages.at(-1).id).toBe('message-0');
    expect(data.nextMessageOffset).toBe(200);
  });

  test('saves both messages together and does not fail a saved turn if recency cannot be updated', async () => {
    process.env.NASRINAI_API_KEY = 'test-model-key';
    db.rpc = jest.fn().mockResolvedValue({ data: { active: true, tier: 'pro', expiresAt: '2099-01-01T00:00:00Z' } });
    const conversations = query();
    conversations.maybeSingle.mockResolvedValue({ data: { id: 'chat-1', user_id: 'owner-1', title: 'Saved chat' } });
    conversations.update = jest.fn().mockReturnThis();
    conversations.lt = jest.fn().mockResolvedValue({ error: { code: 'connection_lost' } });
    const finance = { ...query(), limit: jest.fn().mockResolvedValue({ data: [] }) };
    const messages = { insert: jest.fn() };
    messages.insert.mockReturnValue({
      select: jest.fn().mockResolvedValue({ data: [
        { id: 'user-message', role: 'user', content: 'What did I spend?' },
        { id: 'assistant-message', role: 'assistant', content: 'Here is your total.' },
      ] }),
    });
    const consent = query();
    consent.maybeSingle.mockResolvedValue({ data: { user_id: 'owner-1' } });
    db.from.mockImplementation((name) => ({
      movo_ai_conversations: conversations, movo_ai_messages: messages, movo_ai_financial_consent: consent,
    }[name] || finance));
    const originalFetch = global.fetch;
    global.fetch = jest.fn().mockResolvedValue({
      ok: true, text: async () => JSON.stringify({ context_scope: 'movo', reply: 'Here is your total.' }),
    });
    const log = jest.spyOn(console, 'info').mockImplementation(() => {});
    const error = jest.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const res = response();
      await handler({ method: 'POST', headers, body: { conversationId: 'chat-1', message: 'What did I spend?', consent: true } }, res);
      expect(messages.insert).toHaveBeenCalledTimes(1);
      expect(messages.insert).toHaveBeenCalledWith([
        expect.objectContaining({ user_id: 'owner-1', conversation_id: 'chat-1', role: 'user', content: 'What did I spend?' }),
        expect.objectContaining({ user_id: 'owner-1', conversation_id: 'chat-1', role: 'assistant', content: 'Here is your total.' }),
      ]);
      expect(res.statusCode).toBe(200);
      expect(JSON.parse(res.body).messages.map(({ id }) => id)).toEqual(['user-message', 'assistant-message']);
    } finally {
      global.fetch = originalFetch;
      log.mockRestore();
      error.mockRestore();
    }
  });
});
