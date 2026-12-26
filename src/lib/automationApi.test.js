
// These route fixtures supply a matching live Auth row. Rejection paths use
// the real PostgREST builder adapter in activeSession.test.js.
jest.mock('../../api/_lib/sessionProbe', () => async (db, token, owner) => ({ owner, session: 'a'.repeat(64) }));
const { _test } = require('../../api/log');

describe('background automation API input helpers', () => {
  test('amounts are positive, bounded and rounded to cents', () => {
    expect(_test.amountValue('109.009')).toBe(109.01);
    expect(_test.amountValue(0)).toBe(0);
    expect(_test.amountValue(-1)).toBe(0);
    expect(_test.amountValue('-109.00')).toBe(0);
    expect(_test.amountValue('1.234,50')).toBe(1234.5);
    expect(_test.amountValue('not a number')).toBe(0);
    for (const bad of ['12 and 99', '1e3', '12,34,56', '₱45 card 1234', '1.2.3', '999999999.999', [123]]) expect(_test.amountValue(bad)).toBe(0);
    expect(_test.amountValue(1000000000)).toBe(0);
  });

  test('text is bounded and strips control and markup characters', () => {
    expect(_test.cleanText('  Ga\u0000dc <test>  ', 10)).toBe('Gadc test');
    expect(_test.cleanText('a'.repeat(200), 160)).toHaveLength(160);
  });

  test('account mapping requires an unambiguous match', () => {
    const accounts = [
      { id: '1', name: 'BPI Visa', institution_name: 'BPI', currency: 'PHP' },
      { id: '2', name: 'Cash', institution_name: null, currency: 'PHP' },
    ];
    expect(_test.accountFor(accounts, 'BPI Visa').id).toBe('1');
    expect(_test.accountFor(accounts, '')).toBeNull();
    expect(_test.accountFor([{ id: 'only', name: 'Cash' }], '') .id).toBe('only');
    expect(_test.accountFor(accounts, 'Unknown Card')).toBeNull();
    const sameBank = [
      { id: 'visa', name: 'BPI Visa', institution_name: 'BPI' },
      { id: 'savings', name: 'BPI Savings', institution_name: 'BPI' },
    ];
    expect(_test.accountFor(sameBank, 'BPI Visa').id).toBe('visa');
    expect(_test.accountFor(sameBank, 'BPI')).toBeNull();
  });

  test('a card named after its bank logs to that bank account', () => {
    // Account names follow the institution, so the BPI card and the BPI savings account are both "BPI".
    const accounts = [
      { id: 'bpi-card', name: 'BPI', institution_name: 'BPI', account_type: 'card' },
      { id: 'bpi-bank', name: 'BPI', institution_name: 'BPI', account_type: 'bank' },
      { id: 'gotyme-card', name: 'GoTyme Bank', institution_name: 'GoTyme Bank', account_type: 'card' },
      { id: 'gotyme-bank', name: 'GoTyme Bank', institution_name: 'GoTyme Bank', account_type: 'bank' },
      { id: 'gcash', name: 'GCash', institution_name: 'GCash', account_type: 'e_wallet' },
    ];
    expect(_test.accountFor(accounts, 'BPI Visa').id).toBe('bpi-bank');
    expect(_test.accountFor(accounts, 'BPI').id).toBe('bpi-bank');
    expect(_test.accountFor(accounts, 'GoTyme Debit').id).toBe('gotyme-bank');
    expect(_test.accountFor(accounts, 'GCash').id).toBe('gcash');
    // Two bank accounts at one bank are still ambiguous: nothing is guessed.
    expect(_test.accountFor([...accounts, { id: 'bpi-bank-2', name: 'BPI', institution_name: 'BPI', account_type: 'bank' }], 'BPI Visa')).toBeNull();
  });

  test('idempotency keys are stable for the same payment and differ across transactions', () => {
    const payment = { source: 'applepay', amount: 109, merchant: 'Gadc', card: 'BPI Visa', occurredAt: '2026-10-31T12:01:00.000Z', reference: '' };
    expect(_test.idempotencyKey(payment)).toBe(_test.idempotencyKey({ ...payment }));
    expect(_test.idempotencyKey(payment)).not.toBe(_test.idempotencyKey({ ...payment, amount: 110 }));
    expect(_test.idempotencyKey({ ...payment, reference: 'REF-1' })).toBe(_test.idempotencyKey({ ...payment, reference: 'REF-1' }));
    expect(_test.idempotencyKey({ ...payment, reference: 'REF-1', amount: 110 })).not.toBe(_test.idempotencyKey({ ...payment, reference: 'REF-1' }));
    expect(_test.idempotencyKey({ ...payment, reference: 'REF-1', card: 'Cash' })).not.toBe(_test.idempotencyKey({ ...payment, reference: 'REF-1' }));
  });
});

const { parseVoice, guessCategory } = require('../../api/_lib/voice');

describe('voice parser (Siri Shortcut / Android assistant)', () => {
  const now = new Date('2026-11-02T10:00:00+08:00');
  test.each([
    ['I bought 3 pesos of banana', { type: 'expense', amount: 3, currency: 'PHP', merchant: 'banana' }],
    ['I spent 150 pesos on lunch', { type: 'expense', amount: 150, merchant: 'lunch' }],
    ['I received 2,000 pesos from work', { type: 'income', amount: 2000, merchant: 'work' }],
    ['I spent 80 pesos on a tricycle using my cash account', { amount: 80, merchant: 'a tricycle', accountHint: 'cash' }],
    ['Paid 1,250.50 for Meralco via GCash', { amount: 1250.5, merchant: 'Meralco', accountHint: 'GCash' }],
    ['Gumastos ako ng 80 sa tricycle', { amount: 80, merchant: 'tricycle' }],
    ['spent 12 dollars on coffee', { amount: 12, currency: 'USD', merchant: 'coffee' }],
  ])('%s', (text, expected) => { expect(parseVoice(text, now)).toMatchObject({ ok: true, ...expected }); });

  test('yesterday moves the date back one day', () => {
    expect(parseVoice('I paid 500 pesos for electricity yesterday', now)).toMatchObject({ ok: true, merchant: 'electricity', occurredAt: new Date(now.getTime() - 86400000).toISOString() });
  });

  test('ambiguous requests ask for clarification instead of guessing', () => {
    expect(parseVoice('', now)).toEqual({ ok: false, reason: 'empty' });
    expect(parseVoice('I bought banana', now)).toEqual({ ok: false, reason: 'amount_missing' });
    expect(parseVoice('I spent 50 on bread and 30 on milk', now)).toEqual({ ok: false, reason: 'multiple_amounts' });
    expect(parseVoice('150 pesos', now)).toEqual({ ok: false, reason: 'description_missing' });
  });

  test.each([
    ['I transferred 500 pesos from BPI to GCash', { type: 'transfer', amount: 500, fromHint: 'BPI', toHint: 'GCash' }],
    ['Moved 200 from my cash to Maya', { type: 'transfer', amount: 200, fromHint: 'cash', toHint: 'Maya' }],
    ['Cash in 1000 from BPI to my GCash wallet', { type: 'transfer', amount: 1000, fromHint: 'BPI', toHint: 'GCash' }],
    ['Inilipat ko ang 1,000 mula sa BPI papunta sa GCash', { type: 'transfer', amount: 1000, fromHint: 'BPI', toHint: 'GCash' }],
    ['I got 500 from mom', { type: 'income', amount: 500, merchant: 'mom' }],
    ['I received my salary of 20,000 to my BPI account', { type: 'income', amount: 20000, merchant: 'Salary', accountHint: 'BPI' }],
    ['Nakatanggap ako ng 300 bonus', { type: 'income', amount: 300 }],
  ])('income and transfers: %s', (text, expected) => { expect(parseVoice(text, now)).toMatchObject({ ok: true, ...expected }); });

  test('a transfer needs two different named accounts', () => {
    expect(parseVoice('Transfer 300 to GCash', now)).toEqual({ ok: false, reason: 'transfer_accounts_missing' });
    expect(parseVoice('I transferred 50 from GCash to GCash', now)).toEqual({ ok: false, reason: 'transfer_same_account' });
  });

  test('brand names with digits are not counted as a second amount', () => {
    expect(parseVoice('spent 99 at 7-Eleven', now)).toMatchObject({ ok: true, amount: 99 });
  });

  test('categories', () => {
    expect(guessCategory('banana', 'expense')).toBe('food:groceries');
    expect(guessCategory('tricycle', 'expense')).toBe('transport:public_transportation');
    expect(guessCategory('jollibee and shell gas', 'expense')).toBe('misc:uncategorized_expense'); // mixed signals: review, not a guess
    expect(guessCategory('work', 'income')).toBe('income');
    expect(guessCategory('something', 'expense')).toBe('misc:uncategorized_expense');
  });
});

describe('POST /api/log handler', () => {
  const ACCOUNTS = [
    { id: 'acct-bpi', name: 'BPI Visa', account_type: 'card', institution_name: 'BPI', currency: 'PHP', is_archived: false, display_order: 0 },
    { id: 'acct-cash', name: 'Cash', account_type: 'cash', institution_name: null, currency: 'PHP', is_archived: false, display_order: 1 },
  ];
  const KEY = 'a'.repeat(32);
  let calls; let rpcResult; let tokenRow; let planTier; let settingsQuery;
  const fakeAdmin = () => ({
    from: (table) => {
      let updating = false;
      const q = { _table: table, select: () => q, eq: (column, value) => {
        if (table === 'movo_automation_tokens') settingsQuery.filters[column] = value;
        return q;
      }, order: () => Promise.resolve({ data: ACCOUNTS, error: null }), maybeSingle: () => Promise.resolve({ data: updating && (tokenRow?.active !== settingsQuery.filters.active ||
        tokenRow?.user_id !== settingsQuery.filters.user_id) ? null : tokenRow, error: null }), update: value => { updating = true; settingsQuery.update = value; return q; }, insert: value => {
        settingsQuery.insert = value;
        return Promise.resolve({ error: tokenRow || settingsQuery.conflict ? { code: '23505' } : null });
      } };
      q.then = (ok) => Promise.resolve({ error: null }).then(ok); // update(...).eq(...) awaited
      return q;
    },
    rpc: (name, params) => { if (name === 'movo_plan_status') return Promise.resolve({ data: { tier:planTier, active:true, expiresAt:'2099-01-01T00:00:00Z' }, error:null }); calls.push({ name, params }); return Promise.resolve(rpcResult); },
  });
  const load = () => {
    jest.resetModules();
    jest.doMock('@supabase/supabase-js', () => ({ createClient: (url, key) => (key === 'service' ? fakeAdmin() : { auth: { getUser: async () => ({ data: { user: { id: 'user-1' } }, error: null }) } }) }));
    process.env.SUPABASE_URL = 'https://example.supabase.co'; process.env.SUPABASE_ANON_KEY = 'anon'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'service';
    return require('../../api/log');
  };
  const call = async (handler, body, token = KEY) => {
    const res = { headers: {}, statusCode: 0, body: null, setHeader(k, v) { this.headers[k] = v; }, status(c) { this.statusCode = c; return this; }, json(b) { this.body = b; return this; } };
    await handler({ method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-length': '200' }, body }, res);
    return res;
  };
  beforeEach(() => { planTier = 'pro_plus'; calls = []; settingsQuery = { filters: {} }; rpcResult = { data: { duplicate: false, matched_by: null, transaction_id: 'tx-1' }, error: null }; tokenRow = { user_id: 'user-1', active: true, google_pay_enabled: true }; jest.spyOn(console, 'info').mockImplementation(() => {}); jest.spyOn(console, 'error').mockImplementation(() => {}); });
  afterEach(() => { jest.restoreAllMocks(); jest.dontMock('@supabase/supabase-js'); });

  const register = () => call(load(), { action: 'register', deviceKey: KEY }, 'session');
  test('a device whose linked session ended cannot post using a retained device key', async () => {
    tokenRow.session_handle = 'a'.repeat(64);
    rpcResult = {data:false,error:null};
    const res = await call(load(), {amount: 100, merchant: 'Synthetic', source: 'applepay'});
    expect(res.statusCode).toBe(401);
    expect(calls.map(c=>c.name)).toEqual(['movo_automation_session_active']);
  });
  test('first registration inserts an active device without replacing another owner', async () => {
    tokenRow = null;
    expect((await register()).statusCode).toBe(200);
    expect(settingsQuery.insert).toMatchObject({ active: true, user_id: 'user-1' });
    expect(settingsQuery.update).toBeUndefined();
  });

  test('registration retries change metadata only for the same active device', async () => {
    expect((await register()).statusCode).toBe(200);
    expect(settingsQuery.filters).toEqual({ user_id: 'user-1', active: true, token_hash: expect.stringMatching(/^[a-f0-9]{64}$/) });
    expect(settingsQuery.update).toEqual({ label: 'iOS Shortcuts', default_account_id: null, session_handle: 'a'.repeat(64) });
  });

  test.each([['revoked', { user_id: 'user-1', active: false }], ['foreign', { user_id: 'user-2', active: true }], ['concurrently claimed', null]])(
    'registration cannot replace a %s key', async (_, row) => {
      tokenRow = row;
      settingsQuery.conflict = true;
      expect((await register()).statusCode).toBe(409);
      expect(settingsQuery.update).toEqual({ label: 'iOS Shortcuts', default_account_id: null, session_handle: 'a'.repeat(64) });
      expect(settingsQuery.filters).toMatchObject({ user_id: 'user-1', active: true });
    });

  test.each(['free','pro'])('%s cannot log with a registered automation token', async tier => {
    planTier = tier;
    const response = await call(load(), { amount: 100, merchant: 'Test', source: 'applepay' });
    expect(response.statusCode).toBe(403);
    expect(response.body.error).toBe('pro_plus_required');
    expect(response.body.message).toContain('MOVO Platinum');
    expect(calls).toEqual([]);
  });

  test.each(['applepay', 'googlepay', 'bank', 'notification'])('%s keeps its source, amount, currency, time, merchant and account', async (source) => {
    const handler = load();
    const res = await call(handler, { amount: '₱1,234.50', merchant: 'Jollibee', card: 'BPI Visa', source, occurredAt: '2026-11-01T04:00:00.000Z', reference: 'REF-1' });
    expect(res.statusCode).toBe(200);
    expect(calls).toHaveLength(1);
    expect(calls[0].name).toBe('log_automation_transaction_v2');
    expect(calls[0].params).toMatchObject({ p_source: source, p_transaction_type: 'expense', p_amount: 1234.5, p_currency: 'PHP', p_merchant: 'Jollibee', p_account_id: 'acct-bpi', p_occurred_at: '2026-11-01T04:00:00.000Z', p_external_reference: 'REF-1', p_user_id: 'user-1' });
    expect(res.body).toMatchObject({ success: true, duplicate: false, source });
  });

  test.each([null, {}, { transaction_id: 'tx-1' }, { transaction_id: ' ', duplicate: false }, { duplicate: true }])('no success without a confirmed database result %o', async data => {
    const handler = load();
    rpcResult = { data, error: null };
    for (const body of [
      { source: 'applepay', amount: 110, merchant: 'Coffee', card: 'BPI Visa' },
      { source: 'siri_shortcut', text: 'I transferred 500 from Cash to BPI Visa' },
    ]) {
      const res = await call(handler, body);
      expect(res.statusCode).toBe(502);
      expect(res.body).toMatchObject({ success: false, error: 'unconfirmed_result' });
      expect(res.body.notice).toMatch(/Check your records/);
    }
    expect(calls.map(c => c.name)).toEqual(['log_automation_transaction_v2', 'log_automation_transfer']);
  });

  test.each([
    'You paid PHP 100 at Store. Your OTP is 123456.',
    'Verification code 123456 for a payment of ₱100.',
    'Your card was charged PHP 100 at Store. Pending.',
    'Apple Pay declined. PHP 100 at Sample.',
  ])('filtered alerts never reach a record or the review inbox even with an extracted amount (%s)', async text => {
    const res = await call(load(), { source: 'notification', amount: 100, merchant: 'Sample', card: 'Cash', text });
    expect(res.body).toMatchObject({ success: false, ignored: true });
    expect(res.body.notice).toBeUndefined();
    expect(calls).toEqual([]);
  });

  test('Siri cannot transfer a foreign amount between local accounts', async () => {
    const res = await call(load(), { source: 'siri_shortcut', text: 'I transferred 50 euros from Cash to BPI Visa' });
    expect(res.body).toMatchObject({ success: false, error: 'transfer_currency_mismatch' });
    expect(calls).toEqual([]);
  });

  test('an off Google Pay connector silently drops alerts without writing the ledger or inbox', async () => {
    tokenRow.google_pay_enabled = false;
    const handler = load();
    const payment = { text: 'Paid PHP 50.00 at Jollibee', app: 'BPI' };
    const disabled = await call(handler, { ...payment, source: 'googlepay' });
    expect(disabled.body).toEqual({ success: false, ignored: true, reason: 'connector_disabled' });
    expect(calls).toEqual([]);
    expect((await call(handler, { ...payment, source: 'notification' })).body.success).toBe(true);
  });

  test('Google Pay settings update only the signed-in owner’s active device', async () => {
    tokenRow.google_pay_enabled = false;
    const response = await call(load(), { action: 'google_pay', deviceKey: KEY, enabled: false }, 'user-session');
    expect(response.body).toEqual({ success: true, enabled: false });
    expect(settingsQuery).toEqual({ filters: { token_hash: _test.sha256(KEY), user_id: 'user-1', active: true }, update: { google_pay_enabled: false } });
    tokenRow = null;
    expect((await call(load(), { action: 'google_pay', deviceKey: KEY }, 'user-session')).statusCode).toBe(404);
  });

  test('Apple Wallet alerts log online and in-app Apple Pay on the card account, labelled Wallet', async () => {
    const handler = load();
    const res = await call(handler, { text: 'BPI Amore Cashback Card\n₱1,250.00 at SM Supermarket', app: 'Wallet', source: 'notification' });
    expect(res.statusCode).toBe(200);
    expect(calls[0].params).toMatchObject({ p_source: 'notification', p_transaction_type: 'expense', p_amount: 1250, p_merchant: 'SM Supermarket', p_account_id: 'acct-bpi' });
    expect(calls[0].params.p_note).toMatch(/^Logged from Wallet/);
    const notice = await call(handler, { text: 'BPI Amore Cashback Card\nYour card is ready to use with Apple Pay.', app: 'Wallet', source: 'notification' });
    expect(notice.body).toMatchObject({ ignored: true, reason: 'not_a_transaction' });
    expect(calls).toHaveLength(1);
  });

  test('notice: shown for a new record or a problem, left out for duplicates and ignored notifications', async () => {
    const handler = load();
    const logged = await call(handler, { text: 'You have paid PHP 250.00 to MERALCO. Ref No. ABC12345.', app: 'BPI', source: 'notification' });
    expect(logged.body.notice).toBe(logged.body.message);
    expect(logged.body.notice).toMatch(/Logged/);
    const ignored = await call(handler, { text: 'Your OTP is 482913. Never share it.', app: 'GCash', source: 'notification' });
    expect(ignored.body).not.toHaveProperty('notice');
    rpcResult = { data: { duplicate: true, matched_by: 'cross_source', transaction_id: 'tx-first' }, error: null };
    const duplicate = await call(handler, { text: 'You have paid PHP 250.00 to MERALCO. Ref No. ABC12345.', app: 'BPI', source: 'notification' });
    expect(duplicate.body).not.toHaveProperty('notice');
    const unclear = await call(handler, { text: 'You have paid via GCash to Store X.', app: 'GCash', source: 'notification' });
    expect(unclear.body.success).toBe(false);
    expect(unclear.body.notice).toBe(unclear.body.message);
    expect(unclear.body.notice).not.toBe('');
  });

  test.each([
    ['wallet_payment', 'applepay', { amount: 80, merchant: 'Cafe', card: 'BPI Visa' }],
    ['voice_shortcut', 'siri_shortcut', { text: 'I spent 80 pesos on a tricycle using my cash' }],
  ])('%s and existing shortcuts share the same channel and retry key', async (alias, source, data) => {
    const handler = load();
    for (const name of [alias, source]) {
      const res = await call(handler, { ...data, source: name, reference: 'SAMPLE-123' });
      expect(res.statusCode).toBe(200);
      expect(res.body.source).toBe(source);
    }
    expect(calls[0].params.p_request_id).toMatch(/^[a-f0-9]{64}$/);
    expect(calls[1].params.p_request_id).toBe(calls[0].params.p_request_id);
    expect(calls[0].params.p_note).not.toMatch(/apple|siri/i);
  });

  test('unknown sources are stored as generic notifications, never trusted as given', async () => {
    const handler = load();
    await call(handler, { amount: 10, merchant: 'X', card: 'Cash', source: 'webhook' });
    expect(calls[0].params.p_source).toBe('notification');
  });

  test('Siri sends the spoken sentence; it is parsed, categorised and attributed to Siri', async () => {
    const handler = load();
    const res = await call(handler, { text: 'I spent 80 pesos on a tricycle using my cash', source: 'siri_shortcut' });
    expect(res.statusCode).toBe(200);
    expect(calls[0].params).toMatchObject({ p_source: 'siri_shortcut', p_amount: 80, p_merchant: 'a tricycle', p_account_id: 'acct-cash', p_category: 'transport:public_transportation', p_transaction_type: 'expense' });
    expect(res.body.message).toMatch(/Logged/);
  });

  test('Android assistant income is stored as income', async () => {
    const handler = load();
    await call(handler, { text: 'I received 2,000 pesos from work to my BPI Visa', source: 'android_assistant' });
    expect(calls[0].params).toMatchObject({ p_source: 'android_assistant', p_transaction_type: 'income', p_amount: 2000, p_account_id: 'acct-bpi', p_category: 'income' });
  });

  test('a bank message is read on the server: type, amount, payee, date, reference and account', async () => {
    const handler = load();
    const res = await call(handler, { text: 'BPI: You have paid PHP 250.00 to MERALCO on 10-04-26 03:01 PM. Ref No. ABC12345.', app: 'BPI', source: 'bank' });
    expect(res.statusCode).toBe(200);
    expect(calls[0].name).toBe('log_automation_transaction_v2');
    expect(calls[0].params).toMatchObject({ p_source: 'bank', p_transaction_type: 'expense', p_amount: 250, p_merchant: 'MERALCO', p_account_id: 'acct-bpi', p_external_reference: 'ABC12345', p_category: 'bills:electricity', p_occurred_at: '2026-10-04T07:01:00.000Z' });
    expect(calls[0].params.p_note).toMatch(/You have paid PHP 250.00 to MERALCO/);
  });

  test('money sent to someone is stored as a transfer out of that account', async () => {
    const handler = load();
    await call(handler, { text: 'You have sent PHP 500.00 to MARIA S. via BPI on 10-03-26 1:05 PM. Ref No. 7788990011.', app: 'BPI' });
    expect(calls[0].params).toMatchObject({ p_source: 'notification', p_transaction_type: 'expense', p_category: 'transfer', p_amount: 500, p_account_id: 'acct-bpi' });
  });

  test('one-time codes are ignored: nothing is logged and nothing is stored', async () => {
    const handler = load();
    const res = await call(handler, { text: 'Your OTP is 482913. Never share it.', app: 'GCash', source: 'notification' });
    expect(res.statusCode).toBe(200);
    expect(res.body).toMatchObject({ success: false, ignored: true, reason: 'not_a_transaction' });
    expect(calls).toEqual([]);
  });

  test('Siri transfers log one transfer between the two named accounts', async () => {
    const handler = load();
    rpcResult = { data: { duplicate: false, transaction_id: 'tx-9' }, error: null };
    const res = await call(handler, { text: 'I transferred 500 pesos from BPI Visa to cash', source: 'siri_shortcut' });
    expect(res.statusCode).toBe(200);
    expect(calls).toHaveLength(1);
    expect(calls[0].name).toBe('log_automation_transfer');
    expect(calls[0].params).toMatchObject({ p_from_account_id: 'acct-bpi', p_to_account_id: 'acct-cash', p_amount: 500, p_currency: 'PHP', p_source: 'siri_shortcut', p_user_id: 'user-1' });
    expect(res.body).toMatchObject({ success: true, type: 'transfer', fromAccount: 'BPI Visa', toAccount: 'Cash' });
    expect(res.body.message).toMatch(/Logged transfer of PHP 500.00 from BPI Visa to Cash/);
  });

  test('a transfer to an account MOVO cannot match is refused, never guessed', async () => {
    const handler = load();
    const res = await call(handler, { text: 'I transferred 500 from BPI Visa to Maya', source: 'siri_shortcut' });
    expect(res.statusCode).toBe(409);
    expect(res.body).toMatchObject({ success: false, error: 'transfer_account_match_required' });
    expect(calls).toEqual([]);
  });

  test('before the transfers migration, Siri transfers say so instead of logging something else', async () => {
    const handler = load();
    rpcResult = { data: null, error: { code: 'PGRST202', message: 'Could not find the function public.log_automation_transfer' } };
    const res = await call(handler, { text: 'I transferred 500 from BPI Visa to cash', source: 'siri_shortcut' });
    expect(res.statusCode).toBe(503);
    expect(res.body).toMatchObject({ success: false, error: 'transfer_unavailable' });
    expect(calls.map(c => c.name)).toEqual(['log_automation_transfer']);
  });

  test('unclear speech is not logged and asks for clarification', async () => {
    const handler = load();
    const res = await call(handler, { text: 'I spent 50 on bread and 30 on milk', source: 'siri_shortcut', card: 'Cash' });
    expect(res.statusCode).toBe(422);
    expect(res.body).toMatchObject({ error: 'clarification_required', reason: 'multiple_amounts', savedForReview: true });
    // Nothing is logged; the phrase is kept so the person can log it from the app.
    expect(calls.map(c => c.name)).toEqual(['record_automation_failure']);
    expect(calls[0].params).toMatchObject({ p_reason: 'clarification_required', p_source: 'siri_shortcut', p_spoken_text: 'I spent 50 on bread and 30 on milk', p_user_id: 'user-1', p_amount: null });
  });

  test('a payment with no matching account is kept for review in the app, with its details', async () => {
    const handler = load();
    const res = await call(handler, { amount: '250', merchant: 'Grab', card: 'Wallet Mastercard', source: 'applepay', occurredAt: '2026-11-01T04:00:00.000Z' });
    expect(res.statusCode).toBe(409);
    expect(res.body).toMatchObject({ success: false, error: 'account_match_required', savedForReview: true });
    expect(res.body.message).toMatch(/Saved in MOVO/);
    expect(calls).toHaveLength(1);
    expect(calls[0].name).toBe('record_automation_failure');
    expect(calls[0].params).toMatchObject({ p_reason: 'account_match_required', p_source: 'applepay', p_amount: 250, p_merchant: 'Grab', p_account_hint: 'Wallet Mastercard', p_occurred_at: '2026-11-01T04:00:00.000Z', p_transaction_type: 'expense' });
    expect(calls[0].params.p_request_id).toMatch(/^[a-f0-9]{64}$/);
  });

  test('a rate-limited payment is kept for review; if saving fails the original error is still returned', async () => {
    const handler = load();
    rpcResult = { data: null, error: { message: 'rate_limited' } };
    const res = await call(handler, { amount: 10, merchant: 'X', card: 'Cash', source: 'bank' });
    expect(res.statusCode).toBe(429);
    expect(calls.map(c => c.name)).toEqual(['log_automation_transaction_v2', 'record_automation_failure']);
    expect(res.body).toMatchObject({ error: 'rate_limited', savedForReview: false });
    expect(res.body.message).not.toMatch(/Saved in MOVO/);
  });

  test('an unregistered device key never stores anything', async () => {
    const handler = load();
    tokenRow = null;
    const res = await call(handler, { amount: 10, merchant: 'X', card: 'Cash', source: 'applepay' });
    expect(res.statusCode).toBe(401);
    expect(calls).toHaveLength(0);
  });

  test('a duplicate from another channel is reported, not inserted twice', async () => {
    rpcResult = { data: { duplicate: true, matched_by: 'cross_source', transaction_id: 'tx-first' }, error: null };
    const handler = load();
    const res = await call(handler, { amount: 109, merchant: 'POS GADC', card: 'BPI Visa', source: 'bank' });
    expect(res.body).toMatchObject({ success: true, duplicate: true, matchedBy: 'cross_source', transactionId: 'tx-first' });
    expect(res.body.message).toMatch(/Already in MOVO/);
  });

  test('ambiguous accounts are refused rather than guessed', async () => {
    const handler = load();
    const res = await call(handler, { amount: 10, merchant: 'X', source: 'applepay' });
    expect(res.statusCode).toBe(409);
    expect(res.body.error).toBe('account_match_required');
    expect(calls.map(c => c.name)).toEqual(['record_automation_failure']); // kept for review, never guessed
  });

  test('unregistered or revoked device keys are rejected', async () => {
    tokenRow = { user_id: 'user-1', active: false };
    const handler = load();
    expect((await call(handler, { amount: 10, merchant: 'X', card: 'Cash', source: 'applepay' })).statusCode).toBe(401);
    expect((await call(handler, { amount: 10, merchant: 'X', card: 'Cash' }, 'not-a-key')).statusCode).toBe(401);
  });

  test('database errors map to safe responses without leaking details', async () => {
    const handler = load();
    for (const [message, status] of [['rate_limited', 429], ['account_invalid', 409], ['token_invalid', 401], ['invalid_transaction', 400], ['connection reset by peer', 500]]) {
      rpcResult = { data: null, error: { message } };
      const res = await call(handler, { amount: 10, merchant: 'X', card: 'Cash', source: 'applepay' });
      expect(res.statusCode).toBe(status);
      expect(JSON.stringify(res.body)).not.toMatch(/peer/);
    }
  });

  test('retains a fixed diagnostic when storage errors include private text', async () => {
    const handler = load();
    rpcResult = { data: null, error: { message: 'SYNTHETIC_PRIVATE_PAYMENT_TEXT' } };
    const res = await call(handler, { amount: 10, merchant: 'X', card: 'Cash', source: 'applepay' });
    expect(res.statusCode).toBe(500);
    expect(console.error).toHaveBeenCalledWith('[movo-automation] request failed', { stage: 'persist_transaction' });
    expect(console.error).toHaveBeenCalledWith('[movo-automation] review save failed');
    expect(JSON.stringify([console.error.mock.calls, res.body])).not.toContain('SYNTHETIC_PRIVATE_PAYMENT_TEXT');
  });

  test('a Wallet payment without a merchant name is kept under a clear placeholder', async () => {
    const handler = load();
    const res = await call(handler, { amount: '₱99.00', merchant: '', card: 'BPI Visa', source: 'applepay' });
    expect(res.statusCode).toBe(200);
    expect(calls[0].params.p_merchant).toBe('Wallet purchase');
    expect(calls[0].params.p_request_id).toBe(_test.idempotencyKey({
      source: 'applepay', amount: 99, merchant: 'Apple Pay purchase', card: 'BPI Visa',
      occurredAt: calls[0].params.p_occurred_at,
    }));
  });

  test('an unmatched card name falls back to the device default account', async () => {
    tokenRow = { user_id: 'user-1', active: true, default_account_id: 'acct-cash' };
    const handler = load();
    const res = await call(handler, { amount: 10, merchant: 'X', card: 'My Wallet Nickname', source: 'applepay' });
    expect(res.statusCode).toBe(200);
    expect(calls[0].params.p_account_id).toBe('acct-cash');
    expect(res.body.message).toBe('Logged PHP 10.00 at X in Cash.');
  });

  test('every failure carries success:false and a plain message a Shortcut can show', async () => {
    const handler = load();
    for (const [body, token] of [[{ amount: 0, merchant: 'X', card: 'Cash' }, KEY], [{ amount: 1, merchant: 'X' }, KEY], [{ amount: 1, merchant: 'X', card: 'Cash' }, 'bad']]) {
      const res = await call(handler, body, token);
      expect(res.statusCode).toBeGreaterThanOrEqual(400);
      expect(res.body.success).toBe(false);
      expect(typeof res.body.message).toBe('string');
      expect(res.body.message.length).toBeGreaterThan(10);
    }
  });

  test('income type and explicit currency are passed through', async () => {
    const handler = load();
    await call(handler, { amount: '25.00', merchant: 'Refund', card: 'BPI Visa', source: 'bank', type: 'income', currency: 'usd' });
    expect(calls[0].params).toMatchObject({ p_transaction_type: 'income', p_currency: 'USD' });
  });
});

describe('POST /api/log safe migration handling', () => {
  test('missing v2 migration refuses to log rather than falling back to weaker idempotency', async () => {
    jest.resetModules();
    const calls = [];
    jest.doMock('@supabase/supabase-js', () => ({ createClient: (url, key) => (key === 'service' ? {
      from: () => { const q = { select: () => q, eq: () => q, order: () => Promise.resolve({ data: [{ id: 'acct-cash', name: 'Cash', currency: 'PHP', is_archived: false }], error: null }), maybeSingle: () => Promise.resolve({ data: { user_id: 'u1', active: true }, error: null }), update: () => q }; q.then = (ok) => Promise.resolve({ error: null }).then(ok); return q; },
      rpc: (name, params) => { if (name === 'movo_plan_status') return Promise.resolve({ data: { tier:'pro_plus', active:true, expiresAt:'2099-01-01T00:00:00Z' }, error:null }); calls.push({ name, params }); return Promise.resolve(name === 'log_automation_transaction_v2' ? { data: null, error: { code: 'PGRST202', message: 'Could not find the function public.log_automation_transaction_v2' } } : { data: { duplicate: false, transaction_id: 't1' }, error: null }); },
    } : {}) }));
    process.env.SUPABASE_URL = 'https://example.supabase.co'; process.env.SUPABASE_ANON_KEY = 'anon'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'service';
    jest.spyOn(console, 'info').mockImplementation(() => {});
    const handler = require('../../api/log');
    const res = { headers: {}, setHeader() {}, status(c) { this.statusCode = c; return this; }, json(b) { this.body = b; return this; } };
    await handler({ method: 'POST', headers: { authorization: `Bearer ${'a'.repeat(32)}` }, body: { amount: 50, merchant: 'Bread', source: 'applepay' } }, res);
    expect(res.statusCode).toBe(503);
    expect(calls.map(c => c.name)).toEqual(['log_automation_transaction_v2']);
    jest.dontMock('@supabase/supabase-js'); jest.restoreAllMocks();
  });
});
