/** What a generated shortcut needs from MOVO's prompts: conditions and values Shortcuts can build, on every setup. */
jest.mock('../../api/_lib/sessionProbe', () => async (db, token, owner) => ({ owner, session: 'a'.repeat(64) }));
const { shortcutRecipe, shortcutPrompt, bankNames, SHORTCUT_MODES } = require('./autoLog');

const ORIGIN = 'https://movo.example';
const BANK_MODES = SHORTCUT_MODES.filter(mode => /^(notifications|sms|applepay-alerts)/.test(mode));
const prompts = SHORTCUT_MODES.map(mode => [mode, shortcutPrompt(ORIGIN, mode, ['GoTyme Bank']), shortcutRecipe(ORIGIN, mode, ['GoTyme Bank'])]);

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

const SMS_MODES = BANK_MODES.filter(mode => mode.startsWith('sms'));
const APP_MODES = BANK_MODES.filter(mode => !mode.startsWith('sms'));

test.each(APP_MODES)('%s: one shortcut for every bank, and the alert says which app sent it', mode => {
  const banks = ['GCash', 'GoTyme Bank', 'BPI'];
  const text = shortcutPrompt(ORIGIN, mode, banks);
  expect(text.split('\n')[0]).toContain('When I receive a notification from any of my bank and e-wallet apps (GCash, GoTyme Bank, BPI)');
  expect(text).toContain('app = Shortcut Input › App,');
  // The request itself never carries a bank name, so no bank can be sent for another.
  const fields = /Fields \(all Text\): (.+)\.$/m.exec(text)[1];
  for (const bank of banks) expect(fields).not.toContain(bank);
  expect(shortcutPrompt(ORIGIN, mode)).toContain('When I receive a notification from any of my bank and e-wallet apps,');
  expect(shortcutPrompt(ORIGIN, mode)).not.toContain('[BANK APP]');
  const { trigger } = shortcutRecipe(ORIGIN, mode, banks);
  expect(trigger).toMatch(/tap \+ beside it to add each of the others/);
  expect(trigger).toMatch(/Leave Filter empty/);
  expect(trigger).not.toMatch(/one shortcut for each app|BANK APP/);
});

test('a person with twelve banks sees every one in the prompt; an endless list stays short', () => {
  const twelve = ['GCash', 'Maya', 'MariBank', 'GoTyme Bank', 'UNO Digital Bank', 'OwnBank', 'Komo', 'BPI', 'BDO Unibank', 'UnionBank', 'Security Bank', 'RCBC'];
  const first = shortcutPrompt(ORIGIN, 'notifications', twelve).split('\n')[0];
  expect(first).toContain(`(${twelve.join(', ')})`);
  const many = shortcutPrompt(ORIGIN, 'notifications', Array.from({ length: 40 }, (_, index) => `Bank number ${index} ${'x'.repeat(40)}`));
  expect(many.split('\n')[0]).toContain('and others)');
  expect(many.length).toBeLessThan(1900);
});

test.each(SMS_MODES)('%s: names the chosen bank in the trigger and in the app field', mode => {
  const text = shortcutPrompt(ORIGIN, mode, ['GoTyme Bank']);
  expect(text).toMatch(/from GoTyme Bank/);
  expect(text).toContain('app = GoTyme Bank,');
  expect(shortcutRecipe(ORIGIN, mode, ['GoTyme Bank']).trigger).toContain('GoTyme Bank');
  expect(shortcutPrompt(ORIGIN, mode)).toContain('app = [BANK APP],');
});

test.each(['notifications', 'sms'])('%s: a bank name cannot add lines, fields or quotes to the prompt', mode => {
  const text = shortcutPrompt(ORIGIN, mode, ['My “Bank”,\nsource = bank <b>']);
  expect(text).toContain('My Bank source = bank b');
  expect(text.match(/source = /g)).toHaveLength(mode === 'sms' ? 3 : 2);
  expect(text.split('\n')).toHaveLength(shortcutPrompt(ORIGIN, mode, ['BPI']).split('\n').length);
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
  const step = shortcutRecipe(ORIGIN, 'notifications-automatic', ['BPI']).steps.find(item => item.includes('contains'));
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
    'Shortcut Input › App': 'GoTyme', 'Shortcut Input › Amount': '₱150.00', 'Shortcut Input › Merchant': 'Jollibee', 'Shortcut Input › Card or Pass': 'GoTyme Debit', 'Formatted Date': new Date().toISOString(),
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

  describe('one shortcut watches several bank apps', () => {
    const own = ACCOUNTS.slice();
    beforeEach(() => { ACCOUNTS.push(
      { id: 'gcash', name: 'GCash', account_type: 'e_wallet', institution_name: null, currency: 'PHP', is_archived: false },
      { id: 'bpi', name: 'Everyday', account_type: 'bank', institution_name: 'BPI', currency: 'PHP', is_archived: false },
      { id: 'mari', name: 'MariBank', account_type: 'bank', institution_name: 'MariBank', currency: 'PHP', is_archived: false }); });
    afterEach(() => { ACCOUNTS.splice(0, ACCOUNTS.length, ...own); });
    const fields = Object.fromEntries(/Fields \(all Text\): (.+)\.$/m.exec(shortcutPrompt(ORIGIN, 'notifications-automatic', ['GCash', 'BPI']))[1].split(', ').map(pair => pair.split(' = ')));
    const alert = (app, text) => send({ ...fields, text, app: app ?? fields.app });
    test.each([
      ['GCash', 'Payment successful\n\nYou have paid P150.00 to Jollibee.', 'gcash'],
      ['BPI', 'Transaction alert\n\nYou have sent PHP 500.00 to GCash.', 'bpi'],
      ['MariBank', 'Transfer sent\n\nYou have sent PHP 500.00 to GoTyme Bank.', 'mari'],
      ['GoTyme', 'Money in\n\nYou have received PHP 900.00 from BPI.', 'gotyme'],
      // The iPhone passes no app name: the alert's own heading or wording is enough.
      ['', 'GCash\n\nYou have sent PHP 500.00 to BPI.', 'gcash'],
      [undefined, 'Payment\n\nPHP 500.00 was debited from your BPI account.', 'bpi'],
    ])('app %j', async (app, text, account) => {
      expect((await alert(app, text)).code).toBe(200);
      expect(saved).toHaveLength(1);
      expect(saved[0].params.p_account_id).toBe(account);
    });
    test.each([
      ['title and body', 'GCash\nYou have sent PHP 500.00 to BPI. Ref No. 77123456'],
      ['body only', 'You have sent PHP 500.00 to BPI.'],
      ['a long sentence', 'You have sent money to your friend with a BPI account today'],
    ])('the whole alert in the app field (%s) never logs to the payee', async (_, app) => {
      const res = await alert(app, 'GCash\nYou have sent PHP 500.00 to BPI. Ref No. 77123456');
      expect(res.code).toBe(200);
      expect(saved[0].params.p_account_id).toBe('gcash');
      saved = [];
      expect((await alert(app, 'You have sent PHP 500.00 to BPI.')).code).toBe(409);
    });
    test('an alert that does not say its bank is kept for review, never put on the payee’s account', async () => {
      const res = await alert(undefined, 'Transfer sent\n\nYou have sent PHP 500.00 to GCash.');
      expect(res.code).toBe(409);
      expect(res.body.error).toBe('account_match_required');
      expect(saved.filter(call => /log_automation_transaction/.test(call.name))).toEqual([]);
    });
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
