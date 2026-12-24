import { linkTemplate, readLogLink, parseAmount, sameKey, matchAccount } from './autoLog';

test('parses automation links and rejects bad amounts', () => {
  expect(readLogLink('#log?src=applepay&k=abc&amount=%E2%82%B11%2C234.50&merchant=Jollibee%20QC&card=BPI%20Visa')).toEqual({ amount: 1234.5, merchant: 'Jollibee QC', card: 'BPI Visa', src: 'applepay', source: 'Wallet payment', key: 'abc', ref: '', at: '' });
  expect(readLogLink('#log?amount=0&merchant=x')).toEqual({ invalid: true });
  expect(readLogLink('#settings')).toBeNull();
  expect(readLogLink('#log?amount=99&merchant=%3Cscript%3E&src=evil').src).toBe('notification');
  expect(readLogLink('#log?amount=99&merchant=%3Cb%3Ehi').merchant).toBe('bhi');
});

test.each([['applepay', 'applepay'], ['voice', 'siri_shortcut']])('%s review links keep their channel', (mode, src) => {
  const link = linkTemplate('', mode).slice(1).replace('AMOUNT', '12');
  expect(link).not.toMatch(/apple|siri/i);
  expect(readLogLink(link)).toMatchObject({ src, amount: 12, key: '' });
});

test('amount formats and key comparison', () => {
  expect(parseAmount('PHP 99')).toBe(99);
  expect(parseAmount('1.234,50')).toBe(1234.5);
  expect(parseAmount('-500.00')).toBe(500);
  expect(sameKey('abcd', 'abcd')).toBe(true);
  expect(sameKey('abcd', 'abce')).toBe(false);
  expect(sameKey('', '')).toBe(false);
});

test('matches the paying card to an account', () => {
  const accounts = [{ id: '1', name: 'GCash', account_type: 'e_wallet' }, { id: '2', name: 'Metrobank', institution_name: 'Visa', account_type: 'card', mask: '1234' }];
  expect(matchAccount('Metrobank Visa', accounts).id).toBe('2');
  expect(matchAccount('Card ••1234', accounts).id).toBe('2');
  expect(matchAccount('', accounts).id).toBe('2');
  expect(matchAccount('savings account', [...accounts, { id: '3', name: 'BPI Savings', account_type: 'bank' }]).id).toBe('3');
});

test('a card named after its bank logs to that bank account', () => {
  const accounts = [
    { id: 'bpi-card', name: 'BPI', institution_name: 'BPI', account_type: 'card' },
    { id: 'bpi-bank', name: 'BPI', institution_name: 'BPI', account_type: 'bank' },
    { id: 'gt-card', name: 'GoTyme Bank', institution_name: 'GoTyme Bank', account_type: 'card', mask: '2829' },
    { id: 'gt-bank', name: 'GoTyme Bank', institution_name: 'GoTyme Bank', account_type: 'bank' },
  ];
  expect(matchAccount('BPI Visa', accounts).id).toBe('bpi-bank');
  expect(matchAccount('GoTyme Bank Debit', accounts).id).toBe('gt-bank');
  expect(matchAccount('Card ••2829', accounts).id).toBe('gt-card'); // the exact last 4 digits still name the card
  expect(matchAccount('Unknown', accounts).id).toBe('bpi-bank');
});

test('automation links can carry a reference ID or the raw notification text', () => {
  expect(readLogLink('#log?src=googlepay&amount=250&merchant=Grab&ref=ab-1234').ref).toBe('AB-1234');
  expect(readLogLink('#log?src=notification&amount=500&text=' + encodeURIComponent('You paid PHP 500.00 to Meralco. Ref No. 7781234567')).ref).toBe('7781234567');
});

describe('iPhone Shortcuts recipes and prompts', () => {
  const { shortcutRecipe: recipe, shortcutPrompt: prompt, SHORTCUT_MODES } = require('./autoLog');
  const ORIGIN = 'https://movo.nasrinai.com';

  test.each(SHORTCUT_MODES)('%s: secure POST to MOVO, placeholder only in the header, MOVO\'s own reply', (mode) => {
    const text = prompt(ORIGIN, mode);
    expect(text).not.toMatch(/apple|siri/i);
    expect(text).toContain(`${ORIGIN}/api/log`);
    expect(text).toContain('Method: POST');
    expect(text).toContain('Authorization = [MOVO AUTHORIZATION]');
    expect(text).not.toMatch(/Bearer |in lowercase/);
    expect(text.match(/Method: POST/g)).toHaveLength(1);
    expect(text).toMatch(/do not retry/i);
    if (mode === 'automatic' || mode === 'interactive') expect(text).toContain('occurredAt = Formatted Date');
    expect(text).toContain('Request Body: JSON');
    expect(text).toContain('Never use Open URLs');
    expect(text).toMatch(/Never write your own “logged”/);
    // Every numbered step in the prompt is the same step MOVO shows on screen.
    recipe(ORIGIN, mode).steps.forEach((step, i) => expect(text).toContain(`${i + 1}. ${step}`));
  });

  test('Apple Wallet alerts: Notification trigger for Wallet, app = Wallet, online and in-app payments, taps not doubled', () => {
    const r = recipe(ORIGIN, 'wallet-automatic');
    expect(r.name).toBe('MOVO Wallet alerts');
    expect(r.trigger).toMatch(/Automation → Notification → App: Wallet/);
    expect(r.trigger).toMatch(/online and in-app payments/);
    expect(r.trigger).toMatch(/not added twice/);
    const text = prompt(ORIGIN, 'wallet-automatic');
    expect(text).toContain('app = Wallet, source = notification');
    expect(text).toContain('Use the original Text, including line breaks');
    expect(text).not.toContain('Choose from Menu');
    expect(prompt(ORIGIN, 'wallet')).toContain('Choose from Menu');
  });

  test('bank notifications (automatic): one Notification trigger for every bank app, whole text sent, quiet unless MOVO returns a notice', () => {
    const r = recipe(ORIGIN, 'notifications-automatic');
    expect(r.trigger).toMatch(/iOS 27/);
    expect(r.trigger).toMatch(/Edit → Automation → Notification → App: one of your bank or e-wallet apps/);
    expect(r.trigger).toMatch(/Allow Running When Locked/);
    expect(r.trigger).toMatch(/One shortcut covers all of them/);
    expect(r.steps).toHaveLength(5);
    expect(r.steps[0]).toMatch(/Shortcut Input › Title.*Shortcut Input › Subtitle.*Shortcut Input › Message/);
    expect(r.steps[1]).toMatch(/contains “verification code”.*Stop This Shortcut/);
    expect(r.steps[2]).toMatch(/text = Text, app = Shortcut Input › App, source = notification/);
    expect(r.steps[3]).toBe('Get Dictionary Value — Get Value for Key notice in Contents of URL.');
    expect(r.steps[4]).toMatch(/^If — Dictionary Value has any value: Show Notification/);
    const text = prompt(ORIGIN, 'notifications-automatic');
    expect(text).not.toContain('Choose from Menu');
    expect(text).toMatch(/No menus/);
    expect(text).toContain('Do not extract amounts');
    expect(text.indexOf('Stop This Shortcut')).toBeLessThan(text.indexOf('Method: POST'));
  });

  test('bank notifications (Log / Skip): the menu shows the notification, Skip sends nothing', () => {
    const steps = recipe(ORIGIN, 'notifications').steps.join('\n');
    expect(steps).toMatch(/Choose from Menu — Prompt: Text · Options: Log and Skip/);
    expect(steps).toMatch(/Under Log: Get Contents of URL/);
    expect(steps).toMatch(/Under Skip: no actions \(nothing is sent\)/);
    expect(steps.indexOf('Under Skip')).toBeGreaterThan(steps.indexOf('Under Log: Get Contents of URL'));
  });

  test('Apple Pay: the Transaction trigger\'s own values and an ISO date; automatic is quiet for duplicates', () => {
    const auto = recipe(ORIGIN, 'automatic');
    expect(auto.trigger).toMatch(/Edit → Automation → Transaction/);
    expect(auto.trigger).toMatch(/iOS 26 or earlier: Automation → \+ → Transaction → Run Immediately/);
    expect(auto.steps.join(' ')).toMatch(/amount = Shortcut Input › Amount, merchant = Shortcut Input › Merchant, card = Shortcut Input › Card or Pass, source = wallet_payment, occurredAt = Formatted Date/);
    expect(auto.steps[0]).toMatch(/Format Date — .*ISO 8601/);
    expect(auto.steps.join(' ')).toMatch(/Key notice/);
    expect(prompt(ORIGIN, 'automatic')).not.toContain('Choose from Menu');
    const ask = recipe(ORIGIN, 'interactive').steps.join(' ');
    expect(ask).toMatch(/Choose from Menu/);
    expect(ask).toMatch(/Key message/);
  });

  test('Siri: dictated sentence with the Siri source, spoken reply, no extra fields', () => {
    const steps = recipe(ORIGIN, 'voice').steps.join(' ');
    expect(steps).toMatch(/Dictate Text/);
    expect(steps).toMatch(/text = Dictated Text, source = voice_shortcut\./);
    expect(steps).toMatch(/Speak Text — Dictionary Value/);
    expect(prompt(ORIGIN, 'voice')).toMatch(/Do not add amount or merchant fields/);
    expect(recipe(ORIGIN, 'voice-interactive').steps.join(' ')).toMatch(/Under Skip: no actions/);
  });

  test('an unknown mode falls back to the bank notifications recipe', () => {
    expect(prompt(ORIGIN, 'messages')).toMatch(/MOVO Bank Notifications/);
  });
});



test('Siri App Intent links create a reviewable, untrusted expense', () => {
  const entry = readLogLink('#/log?src=siri_shortcut&amount=250.50&merchant=Groceries');
  expect(entry).toMatchObject({ amount: 250.5, merchant: 'Groceries', src: 'siri_shortcut', source: 'Voice shortcut', key: '' });
  expect(sameKey(entry.key, '')).toBe(false);
  expect(readLogLink('#/log?src=siri_shortcut&amount=0&merchant=Groceries')).toEqual({ invalid: true });
});

test.each(['sms', 'applepay-alerts'])('%s prompts keep the selected source and confirmation mode', source => {
  const { shortcutPrompt, SHORTCUT_MODES } = require('./autoLog');
  expect(new Set(SHORTCUT_MODES).size).toBe(12);
  for (const mode of [source, source + '-automatic']) {
    const prompt = shortcutPrompt('https://movo.example', mode);
    expect(prompt).toContain(source === 'sms' ? 'source = bank' : 'source = notification');
    expect(prompt).toContain('Use the original Text');
    expect(prompt.includes('Skip sends nothing')).toBe(mode === source);
    expect(prompt.includes('Choose from Menu')).toBe(mode === source);
    expect(prompt).toContain(mode === source ? 'Key message' : 'Key notice');
  }
});

test('the repeat window distinguishes reference, card, owner and payment time', () => {
  const { isRepeat } = require('./autoLog');
  const entry = { src: 'notification', merchant: 'Test bakery', amount: 9, card: 'A', ref: '1001', at: '2026-11-02T09:30:00Z' };
  expect(isRepeat(entry, 'owner-a')).toBe(false);
  expect(isRepeat(entry, 'owner-a')).toBe(true);
  expect(isRepeat(entry, 'owner-b')).toBe(false);
  expect(isRepeat({ ...entry, ref: '1002' }, 'owner-a')).toBe(false);
  expect(isRepeat({ ...entry, card: 'B' }, 'owner-a')).toBe(false);
  expect(isRepeat({ ...entry, ref: '', at: '2026-11-02T09:31:00Z' }, 'owner-a')).toBe(false);
});
