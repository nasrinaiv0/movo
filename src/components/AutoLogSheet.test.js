import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import AutoLogSheet from './AutoLogSheet';
import { readLogLink, sameKey } from '../lib/autoLog';
import { nativePlatform } from '../lib/platform';

jest.mock('../lib/platform', () => ({ ...jest.requireActual('../lib/platform'), nativePlatform: jest.fn(() => 'web') }));

global.IS_REACT_ACT_ENVIRONMENT = true;
const KEY = 'c33352427f9f5a1b2c3d4e5f60718293';

test('only Copy key includes the authorization value in all six generated recipes', async () => {
  const copied = [];
  Object.assign(navigator, { clipboard: { writeText: (t) => { copied.push(t); return Promise.resolve(); } } });
  const el = document.createElement('div'); document.body.appendChild(el);
  const root = createRoot(el);
  const render = (autoLog) => act(() => root.render(<AutoLogSheet prefs={{ autoLog, autoLogKey: KEY }} setPref={() => {}} status="ready" accounts={[]} cloudMode notify={() => {}} onResetKey={() => {}} onClose={() => {}} />));
  const button = (label) => [...el.querySelectorAll('button')].find(b => b.textContent.includes(label));
  const copyPrompt = async () => {
    await act(async () => { button('Copy prompt').click(); });
    const prompt = copied.at(-1);
    expect(prompt).toContain('Authorization = [MOVO AUTHORIZATION]');
    expect(prompt).not.toContain(KEY);
    return prompt;
  };
  render(true);
  expect(el.textContent).toContain('Registered for background logging');
  expect(el.textContent).not.toContain(KEY);
  // Bank notifications are the default.
  expect(button('Bank notifications').getAttribute('aria-checked')).toBe('true');
  expect(el.textContent).not.toContain('Bank texts');
  expect(el.textContent).toContain('MOVO Bank Notifications');
  // Steps with a second action keep it on screen (“If — … : Show Notification — Title: MOVO”).
  expect(el.textContent).toContain('Show Notification — Title: MOVO');
  let text = await copyPrompt();
  await act(async () => button('Copy key').click());
  expect(copied.at(-1)).toBe(`Bearer ${KEY}`);
  await act(async () => button('Copy review link').click());
  const review = copied.at(-1);
  expect(el.querySelector('.al-code').dir).toBe('ltr');
  expect(el.querySelector('.al-code').textContent).toBe(review);
  expect(review).not.toContain(KEY);
  expect(review).not.toContain('&k=');
  const entry = readLogLink(new URL(review.replace('AMOUNT', '12.34')).hash);
  expect(entry.amount).toBe(12.34);
  expect(entry.source).toBe('Notification');
  expect(sameKey(entry.key, KEY)).toBe(false);
  expect(text).toContain('source = notification');
  expect(text).toContain('Key notice');
  expect(text).not.toContain('Choose from Menu');
  await act(async () => { button('Wallet payment').click(); });
  expect(el.textContent).toContain('Format Date');
  text = await copyPrompt();
  expect(text).toContain('source = wallet_payment');
  await act(async () => { button('Card issuer alerts').click(); });
  expect(el.textContent).toContain('including online and in-app purchases when the issuer reports them');
  expect(el.textContent).toContain('source = notification');
  await act(async () => { button('Wallet alerts').click(); });
  expect(el.textContent).toContain('App: Wallet');
  text = await copyPrompt();
  expect(text).toContain('app = Wallet, source = notification');
  await act(async () => { button('Voice shortcut').click(); });
  expect(el.textContent).toContain('Dictate Text');
  text = await copyPrompt();
  expect(text).toContain('source = voice_shortcut');
  render(false);
  expect(await copyPrompt()).toContain('Under Skip');
  await act(async () => button('Wallet payment').click());
  expect(await copyPrompt()).toContain('occurredAt');
  await act(async () => { button('Bank notifications').click(); });
  text = await copyPrompt();
  expect(text).toContain('Choose from Menu');
  expect(text).toContain('Under Skip: no actions');
  act(() => root.unmount());
});

test('app alerts need no bank choice; bank texts still name one of the person’s own banks', async () => {
  const copied = [];
  Object.assign(navigator, { clipboard: { writeText: async text => { copied.push(text); } } });
  const accounts = [
    { id: 'a', name: 'GCash', account_type: 'e_wallet', currency: 'PHP' },
    { id: 'b', name: 'Everyday', institution_name: 'GoTyme Bank', account_type: 'bank', currency: 'PHP' },
    { id: 'c', name: 'Cash', account_type: 'cash', currency: 'PHP' },
  ];
  const el = document.createElement('div'); document.body.appendChild(el);
  const root = createRoot(el);
  const click = label => act(async () => [...el.querySelectorAll('button')].find(b => b.textContent.includes(label)).click());
  const picker = () => el.querySelector('.al-bank select');
  const automatic = 'One setup covers all your banks';
  try {
    act(() => root.render(<AutoLogSheet prefs={{ autoLog: true, autoLogKey: KEY }} setPref={() => {}} status="ready" accounts={accounts} cloudMode notify={() => {}} onResetKey={() => {}} onClose={() => {}} />));
    for (const mode of ['Bank notifications', 'Card issuer alerts']) {
      await click(mode);
      expect(picker()).toBeNull();
      expect(el.textContent).toContain(automatic);
      await click('Copy prompt');
      expect(copied.at(-1)).toContain('bank and e-wallet apps (GCash, GoTyme Bank)');
      expect(copied.at(-1)).toContain('app = Shortcut Input › App, source = notification');
    }
    await click('Bank SMS');
    expect(el.textContent).not.toContain(automatic);
    expect([...picker().options].map(option => option.value)).toEqual(['GCash', 'GoTyme Bank']);
    await act(async () => { picker().value = 'GoTyme Bank'; picker().dispatchEvent(new Event('change', { bubbles: true })); });
    expect(el.querySelector('.al-trigger').textContent).toContain('Sender: GoTyme Bank');
    await click('Copy prompt');
    expect(copied.at(-1)).toContain('When I receive a message from GoTyme Bank');
    expect(copied.at(-1)).toContain('app = GoTyme Bank, source = bank');
    for (const other of ['Wallet payment', 'Wallet alerts', 'Voice shortcut']) {
      await click(other);
      expect(picker()).toBeNull();
      expect(el.textContent).not.toContain(automatic);
    }
    expect(copied.join(' ')).not.toContain('BANK APP');
  } finally { act(() => root.unmount()); el.remove(); }
});

test('independent API recipes use the reviewed backend while review links keep the public app origin', async () => {
  const saved = process.env.REACT_APP_API_ORIGIN;
  const copied = [];
  process.env.REACT_APP_API_ORIGIN = 'https://api.movo.example';
  Object.assign(navigator, { clipboard: { writeText: text => { copied.push(text); return Promise.resolve(); } } });
  const el = document.createElement('div'); document.body.appendChild(el);
  const root = createRoot(el);
  try {
    act(() => root.render(<AutoLogSheet prefs={{ autoLog: true, autoLogKey: KEY }} setPref={() => {}} status="ready" accounts={[]} cloudMode notify={() => {}} onResetKey={() => {}} onClose={() => {}} />));
    expect(el.textContent).toContain('https://api.movo.example/api/log');
    expect(el.textContent).not.toContain(KEY);
    const copy = async label => { await act(async () => [...el.querySelectorAll('button')].find(button => button.textContent.includes(label)).click()); return copied[copied.length - 1]; };
    expect(await copy('Copy prompt')).toContain(`https://api.movo.example/api/log`);
    expect(await copy('Copy review link')).toContain(`${window.location.origin}/#log?`);
  } finally {
    act(() => root.unmount()); el.remove();
    if (saved === undefined) delete process.env.REACT_APP_API_ORIGIN; else process.env.REACT_APP_API_ORIGIN = saved;
  }
});

test('Android loads the Google Pay setting, confirms each toggle with the server and copies setup with a placeholder key', async () => {
  nativePlatform.mockReturnValue('android');
  const originalFetch = global.fetch;
  let enabled = false;
  let completeEnable;
  global.fetch = jest.fn(async (_url, request) => {
    const body = JSON.parse(request.body);
    if (body.enabled === true) await new Promise(resolve => { completeEnable = resolve; });
    if (typeof body.enabled === 'boolean') enabled = body.enabled;
    return { ok: true, json: async () => ({ success: true, enabled }) };
  });
  const copied = [];
  Object.assign(navigator, { clipboard: { writeText: async text => { copied.push(text); } } });
  const el = document.createElement('div'); document.body.appendChild(el);
  const root = createRoot(el);
  const renderSheet = () => act(() => root.render(<AutoLogSheet prefs={{ autoLogKey: KEY }} setPref={() => {}} status="ready" cloudMode session={{ access_token: 'session' }} notify={() => {}} onResetKey={() => {}} onClose={() => {}} />));
  try {
    renderSheet();
    const button = label => [...el.querySelectorAll('button')].find(item => item.textContent.includes(label));
    await act(async () => button('Google Pay').click());
    const toggle = el.querySelector('[role="switch"][aria-label="Google Pay connector"]');
    expect(toggle.getAttribute('aria-checked')).toBe('false');
    expect(button('Copy key').disabled).toBe(true);
    await act(async () => toggle.click());
    await act(async () => button('Bank SMS').click());
    act(() => root.render(null));
    renderSheet();
    await act(async () => button('Google Pay').click());
    const reopenedToggle = el.querySelector('[role="switch"][aria-label="Google Pay connector"]');
    expect(reopenedToggle.disabled).toBe(true);
    expect(global.fetch).toHaveBeenCalledTimes(2);
    await act(async () => completeEnable());
    expect(reopenedToggle.getAttribute('aria-checked')).toBe('true');
    expect(JSON.parse(global.fetch.mock.calls[1][1].body)).toEqual({ action: 'google_pay', deviceKey: KEY, enabled: true });
    await act(async () => button('Copy setup').click());
    expect(copied[0]).toContain('app: Google Wallet · source: googlepay');
    expect(copied[0]).not.toContain(KEY);
    await act(async () => reopenedToggle.click());
    expect(reopenedToggle.getAttribute('aria-checked')).toBe('false');
    expect(JSON.parse(global.fetch.mock.calls[3][1].body).enabled).toBe(false);
    await act(async () => button('Bank notifications').click());
    await act(async () => button('Copy setup').click());
    expect(copied[1]).toContain('app: the name of the app that sent the alert · source: notification.');
    expect(copied[1]).toContain('One rule can watch all of them.');
    await act(async () => button('Bank SMS').click());
    expect(el.textContent).toContain('known bank sender');
  } finally {
    act(() => root.unmount()); el.remove();
    global.fetch = originalFetch; nativePlatform.mockReturnValue('web');
  }
});

test('prompts work without registration, keys wait until ready, missing clipboard gives feedback', async () => {
  const el = document.createElement('div'); document.body.appendChild(el);
  const root = createRoot(el);
  const original = navigator.clipboard;
  const notify = jest.fn();
  const render = status => act(() => root.render(<AutoLogSheet prefs={{ autoLogKey: KEY }} status={status} cloudMode notify={notify} onClose={() => {}} />));
  const button = label => [...el.querySelectorAll('button')].find(b => b.textContent.includes(label));
  try {
    Object.assign(navigator, { clipboard: undefined });
    for (const status of ['registering', 'error']) {
      render(status);
      expect(button('Copy key').disabled).toBe(true);
      expect(button('Copy review link').disabled).toBe(true);
    }
    expect(button('Copy prompt').disabled).toBe(false);
    render('ready');
    await act(async () => button('Copy prompt').click());
    expect(notify).toHaveBeenCalledWith(expect.stringMatching(/Could not copy/));
    expect(notify).toHaveBeenCalledTimes(1);
  } finally {
    Object.assign(navigator, { clipboard: original });
    act(() => root.unmount()); el.remove();
  }
});

test('all iPhone sources support local reviews without a key, network or stale input', async () => {
  const priorFetch = global.fetch;
  const priorClipboard = navigator.clipboard;
  const fetcher = jest.fn();
  const copy = jest.fn(async () => {});
  nativePlatform.mockReturnValue('ios');
  global.fetch = fetcher;
  Object.assign(navigator, { clipboard: { writeText: copy } });
  const el = document.createElement('div'); document.body.appendChild(el);
  const root = createRoot(el);
  const render = (showBalance, autoLog) => act(async () => root.render(<AutoLogSheet showBalance={showBalance} prefs={{ autoLog }} setPref={() => {}} status="needs-signin" accounts={[{ id: 'a', name: 'Cash', currency: 'PHP' }, { id: 'b', name: 'Savings', currency: 'PHP' }]} notify={() => {}} onClose={() => {}} />));
  const click = async (name, selector = 'button') => act(async () => {
    const button = Array.from(el.querySelectorAll(selector)).find(b => b.textContent.trim() === name);
    expect(button).toBeDefined();
    button.click();
  });
  const result = () => el.querySelector('.al-example [role="status"]').textContent;
  try {
    await render(true, false);
    for (const [name, expected] of [
      ['Bank notifications', 'Expense'], ['Wallet payment', 'Expense'], ['Wallet alerts', 'Expense'],
      ['Card issuer alerts', 'Expense'], ['Bank SMS', 'Income'], ['Voice shortcut', 'Expense'],
    ]) {
      await click(name, '.al-mode strong');
      const details = el.querySelector('.al-test');
      expect(details.open).toBe(false);
      await act(async () => { details.open = true; details.dispatchEvent(new Event('toggle')); });
      expect(result()).toBe('');
      await click('Preview', '.al-example button');
      expect(result()).toContain(expected);
      expect(el.textContent).not.toMatch(/apple|siri/i);
      expect(el.querySelector('.al-example textarea')?.value || '').not.toMatch(/apple|siri/i);
      expect(result()).toContain(name === 'Bank SMS' ? '1,500.00' : '150.00');
      expect(el.querySelector('.al-example').textContent).toContain('Confirm each record in MOVO.');
      expect(fetcher).not.toHaveBeenCalled();
      expect(copy).not.toHaveBeenCalled();
    }
    await click('Transfer', '.al-examples button');
    expect(result()).toBe('');
    await click('Preview', '.al-example button');
    expect(result()).toContain('Cash → Savings');
    await render(false, true);
    expect(result()).not.toContain('500');
    const box = el.querySelector('.al-example textarea');
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(box, 'I paid 20 for coffee and 50 for lunch');
      box.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(result()).toBe('');
    await click('Preview', '.al-example button');
    expect(result()).toContain('No clear transaction found');
    expect(fetcher).not.toHaveBeenCalled();
    expect(copy).not.toHaveBeenCalled();
  } finally {
    act(() => root.unmount()); el.remove();
    global.fetch = priorFetch; navigator.clipboard = priorClipboard;
    nativePlatform.mockReturnValue('web');
  }
});
