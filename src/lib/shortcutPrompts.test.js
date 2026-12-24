/** What a generated shortcut needs from MOVO's prompts: conditions and values Shortcuts can build, on every setup. */
jest.mock('../../api/_lib/sessionProbe', () => async (db, token, owner) => ({ owner, session: 'a'.repeat(64) }));
const { shortcutRecipe, shortcutPrompt, bankNames, SHORTCUT_MODES } = require('./autoLog');

const ORIGIN = 'https://movo.example';
const BANK_MODES = SHORTCUT_MODES.filter(mode => /^(notifications|sms|applepay-alerts)/.test(mode));
const prompts = SHORTCUT_MODES.map(mode => [mode, shortcutPrompt(ORIGIN, mode, 'GoTyme Bank'), shortcutRecipe(ORIGIN, mode, 'GoTyme Bank')]);

test.each(prompts)('%s: every condition is one Shortcuts can check', (mode, text, { steps }) => {
  for (const step of steps.filter(item => /^(Under Log: )?If — /.test(item))) {
    expect(step).toMatch(/(contains “[^”]+”|has any value|does not have any value)/);
    expect(step).not.toMatch(/unless|matches|identifies|sign-in|promotion|declined|completed|missing/i);
  }
  expect(text).not.toMatch(/If available|If unavailable|cannot be applied|chosen sender|institution/i);
});

test.each(prompts)('%s: says what starts it, carries no tap path, and stays short', (mode, text, recipe) => {
  const first = text.split('\n')[0];
  expect(first).toContain(recipe.name);
  expect(first).toMatch(mode.startsWith('voice') ? /Listen to one sentence/ : /When I (receive a (notification|message) from|pay with)/);
  expect(text).not.toContain('→');
  expect(text).not.toContain(recipe.trigger);
  expect(text.length).toBeLessThan(1500);
  expect(text).toContain('[MOVO AUTHORIZATION]');
});

test.each(BANK_MODES)('%s: names the chosen bank in the trigger and in the app field', mode => {
  const text = shortcutPrompt(ORIGIN, mode, 'GoTyme Bank');
  expect(text).toMatch(/from GoTyme Bank/);
  expect(text).toContain('app = GoTyme Bank,');
  expect(shortcutRecipe(ORIGIN, mode, 'GoTyme Bank').trigger).toContain('GoTyme Bank');
  expect(shortcutPrompt(ORIGIN, mode)).toContain('app = [BANK APP],');
});

test('a bank name cannot add lines, fields or quotes to the prompt', () => {
  const text = shortcutPrompt(ORIGIN, 'notifications', 'My “Bank”,\nsource = bank <b>');
  expect(text).toContain('app = My Bank source = bank b, source = notification');
  expect(text.split('\n')).toHaveLength(shortcutPrompt(ORIGIN, 'notifications', 'BPI').split('\n').length);
});

test('bank choices come from the person’s own bank, e-wallet and card accounts, each once', () => {
  expect(bankNames([
    { name: 'BPI Visa', institution_name: 'BPI', account_type: 'card' },
    { name: 'BPI Savings', institution_name: 'BPI', account_type: 'bank' },
    { name: 'GCash', institution_name: '', account_type: 'e_wallet' },
    { name: 'Wallet', account_type: 'cash' },
    { name: 'Old bank', account_type: 'bank', is_archived: true },
  ])).toEqual(['BPI', 'GCash']);
  expect(bankNames()).toEqual([]);
});

const stopsLocally = text => {
  const step = shortcutRecipe(ORIGIN, 'notifications-automatic', 'BPI').steps.find(item => item.includes('contains'));
  return [...step.matchAll(/contains “([^”]+)”/g)].some(([, words]) => text.toLowerCase().includes(words.toLowerCase()));
};
test('one-time codes stop on the phone; payments that only mention a code are still sent', () => {
  for (const code of ['Your OTP is 482913. Do not share this with anyone.', '482913 is your GCash verification code.', 'Your one-time PIN is 123456. Do not share it.', '123456 is your OTP for PHP 500.00.']) expect([code, stopsLocally(code)]).toEqual([code, true]);
  for (const payment of [
    'You have sent PHP 500.00 to MARIA S. 09171234567 on 10-03-26 1:05 PM. Ref No. 7788990011. Never share your MPIN or OTP.',
    'You have paid P5.13 via GCash to PYMY Connect IQ on 10-04-26 03:01:06 AM. Ref. No. 342984713.',
    'Your BDO card ending 1234 was used for PHP 2,500.00 at SM STORE',
    'You have received PHP 1,500.00 of GCash from JUAN D.',
  ]) expect([payment, stopsLocally(payment)]).toEqual([payment, false]);
});

describe('the request each prompt describes is saved by the real endpoint', () => {
  const ACCOUNTS = [
    { id: 'gotyme', name: 'GoTyme Bank', account_type: 'bank', institution_name: 'GoTyme Bank', currency: 'PHP', is_archived: false },
    { id: 'cash', name: 'Cash', account_type: 'cash', institution_name: null, currency: 'PHP', is_archived: false },
  ];
  let saved;
  const send = async (body, authorization = `Bearer ${'a'.repeat(32)}`) => {
    const query = { select: () => query, eq: () => query, update: () => query, order: async () => ({ data: ACCOUNTS, error: null }),
      maybeSingle: async () => ({ data: { user_id: 'user-1', active: true }, error: null }), then: done => Promise.resolve({ error: null }).then(done) };
    const admin = { from: () => query, rpc: async (name, params) => {
      if (name === 'movo_plan_status') return { data: { tier: 'pro_plus', active: true, expiresAt: '2099-01-01T00:00:00Z' }, error: null };
      saved.push({ name, params });
      return { data: { duplicate: false, transaction_id: 'tx-1' }, error: null };
    } };
    jest.resetModules();
    jest.doMock('@supabase/supabase-js', () => ({ createClient: () => admin }));
    Object.assign(process.env, { SUPABASE_URL: 'https://example.supabase.co', SUPABASE_ANON_KEY: 'anon', SUPABASE_SERVICE_ROLE_KEY: 'service' });
    const res = { setHeader() {}, status(code) { this.code = code; return this; }, json(value) { this.body = value; return this; } };
    await require('../../api/log')({ method: 'POST', headers: { authorization }, body }, res);
    return res;
  };
  beforeEach(() => { saved = []; jest.spyOn(console, 'info').mockImplementation(() => {}); jest.spyOn(console, 'warn').mockImplementation(() => {}); });
  afterEach(() => { jest.restoreAllMocks(); jest.dontMock('@supabase/supabase-js'); });

  const VALUES = {
    Text: 'Payment successful\n\nYou paid PHP 150.00 to Jollibee.', 'Dictated Text': 'I spent 150 pesos on lunch using cash',
    'Shortcut Input › Amount': '₱150.00', 'Shortcut Input › Merchant': 'Jollibee', 'Shortcut Input › Card or Pass': 'GoTyme Debit', 'Formatted Date': new Date().toISOString(),
  };
  test.each(prompts)('%s', async (mode, text) => {
    const wallet = mode.replace('-automatic', '') === 'wallet';
    const fields = /Fields \(all Text\): (.+)\.$/m.exec(text)[1].split(', ').map(pair => pair.split(' = '));
    const body = Object.fromEntries(fields.map(([key, value]) => [key, VALUES[value] || value]));
    if (wallet) body.text = 'GoTyme Bank\n\n₱150.00 at Jollibee';
    const res = await send(body);
    expect(res.code).toBe(200);
    expect(res.body).toMatchObject({ success: true, amount: 150 });
    expect(res.body.notice).toBe(res.body.message);
    expect(saved).toHaveLength(1);
    expect(saved[0].params).toMatchObject({ p_account_id: mode.startsWith('voice') ? 'cash' : 'gotyme', p_amount: 150 });
  });

  test.each(['Bearer KEY', 'bearer KEY', 'Bearer Bearer KEY', '[Bearer KEY]', 'Bearer [Bearer KEY]'])('the pasted key works as %s', async value => {
    expect((await send({ amount: 10, merchant: 'X', card: 'Cash' }, value.replace('KEY', 'a'.repeat(32)))).code).toBe(200);
  });
  test.each(['[MOVO AUTHORIZATION]', 'Bearer [MOVO AUTHORIZATION]', '', 'Bearer ', `Bearer ${'a'.repeat(32)} extra`, `Bearer ${'a'.repeat(31)}g`])('%s is refused, says how to fix it and saves nothing', async value => {
    const res = await send({ amount: 10, merchant: 'X', card: 'Cash' }, value);
    expect(res.code).toBe(401);
    expect(res.body.notice).toMatch(/Copy key/);
    expect(saved).toEqual([]);
  });
});
