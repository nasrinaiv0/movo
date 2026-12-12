import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { supabase } from '../lib/supabaseClient';
import OwnerConsole from './OwnerConsole';

jest.mock('../lib/supabaseClient', () => ({ supabase: { auth: {
  getSession: jest.fn(), onAuthStateChange: jest.fn(), signOut: jest.fn(),
  mfa: { listFactors: jest.fn() },
} } }));
global.IS_REACT_ACT_ENVIRONMENT = true;
const originalFetch = global.fetch;
const session = { user: { id: 'first' }, access_token: 'first-test-session' };
const reply = (status, body) => ({ ok: status === 200, status, json: async () => body });
const overview = reply(200, { metrics: {} });
let node, root, event;
const click = async selector => act(async () => node.querySelector(selector).click());
async function render() {
  node = document.createElement('div');
  document.body.appendChild(node);
  root = createRoot(node);
  await act(async () => root.render(<OwnerConsole />));
}
beforeEach(() => {
  jest.resetAllMocks();
  localStorage.clear();
  global.fetch = jest.fn().mockResolvedValue(overview);
  supabase.auth.getSession.mockResolvedValue({ data: { session } });
  supabase.auth.onAuthStateChange.mockImplementation(fn => {
    event = fn;
    return { data: { subscription: { unsubscribe: jest.fn() } } };
  });
});
afterEach(() => {
  act(() => root.unmount());
  node.remove();
  global.fetch = originalFetch;
});

test('shows no workspace while checking access, including on account switch', async () => {
  let finish;
  global.fetch.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  await render();
  expect(node.querySelector('nav')).toBeNull();
  global.fetch.mockResolvedValueOnce(reply(403, { error: 'not_owner' }));
  await act(async () => event('SIGNED_IN', { user: { id: 'second' }, access_token: 'second' }));
  await act(async () => finish(overview));
  expect(node.querySelector('nav')).toBeNull();
  expect(node.textContent).toContain('Owner access required');
  expect(supabase.auth.mfa.listFactors).not.toHaveBeenCalled();
});

test.each([
  [401, { error: 'invalid_session' }, 'Session expired'],
  [403, { error: 'not_owner' }, 'Owner access required'],
  [503, { error: 'internal_failure' }, 'Access check unavailable'],
  [200, null, 'Access check unavailable'],
  [200, {}, 'Access check unavailable'],
  [200, { error: 'invalid_response' }, 'Access check unavailable'],
])('denies unexpected authorization response %s %j without enrolling MFA', async (status, body, heading) => {
  global.fetch.mockResolvedValueOnce(reply(status, body));
  await render();
  expect(node.querySelector('nav')).toBeNull();
  expect(node.querySelector('h1').textContent).toBe(heading);
  expect(supabase.auth.mfa.listFactors).not.toHaveBeenCalled();
});

test('only an explicit MFA requirement opens verification and the new token is checked', async () => {
  global.fetch.mockResolvedValueOnce(reply(403, { error: 'mfa_required' }));
  supabase.auth.mfa.listFactors.mockResolvedValue({ data: { totp: [{ id: 'factor', status: 'verified' }] } });
  await render();
  expect(node.textContent).toContain('Verify your identity');
  expect(node.querySelector('nav')).toBeNull();
  await act(async () => event('MFA_CHALLENGE_VERIFIED', { ...session, access_token: 'fresh-test-token' }));
  expect(global.fetch.mock.calls.map(([, options]) => options.headers.Authorization))
    .toEqual(['Bearer first-test-session', 'Bearer fresh-test-token']);
  expect(node.querySelector('h1').textContent).toBe('Overview');
});

test('late session lookup cannot restore a signed-out view', async () => {
  let finish;
  supabase.auth.getSession.mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  await render();
  await act(async () => event('SIGNED_OUT', null));
  await act(async () => finish({ data: { session } }));
  expect(global.fetch).not.toHaveBeenCalled();
  expect(node.querySelector('input[type=email]')).not.toBeNull();
});

test('failed device sign-out locks the console and offers retry without provider details', async () => {
  supabase.auth.signOut.mockResolvedValueOnce({ error: new Error('private detail') }).mockResolvedValueOnce({});
  await render();
  await click('[aria-label="Sign out"]');
  expect(supabase.auth.signOut).toHaveBeenCalledWith({ scope: 'local' });
  expect(node.querySelector('nav')).toBeNull();
  expect(node.textContent).not.toContain('private detail');
  await click('.occ-gate button');
  expect(node.querySelector('input[type=email]')).not.toBeNull();
});

test('choosing the active module preserves its data and searching focuses the new heading', async () => {
  await render();
  await click('[aria-current=page]');
  expect(node.querySelector('.occ-overview-tools')).not.toBeNull();
  const field = node.querySelector('[aria-label="Jump to a module"]');
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(field, 'experience');
    field.dispatchEvent(new Event('input', { bubbles: true }));
  });
  global.fetch.mockResolvedValueOnce(reply(200, { settings: {} }));
  await act(async () => field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })));
  expect(document.activeElement).toBe(node.querySelector('h1'));
  expect(document.activeElement.textContent).toBe('App Experience');
});

test('tab refocus with the same token keeps the active authenticator challenge', async () => {
  global.fetch.mockResolvedValue(reply(403, { error: 'mfa_required' }));
  supabase.auth.mfa.listFactors.mockResolvedValue({ data: { totp: [{ id: 'factor', status: 'verified' }] } });
  await render();
  const field = node.querySelector('input');
  expect(field).not.toBeNull();
  await act(async () => event('SIGNED_IN', { ...session }));
  expect(node.querySelector('input')).toBe(field);
  expect(supabase.auth.mfa.listFactors).toHaveBeenCalledTimes(1);
});

test('a new login for the same owner must be verified again before rendering', async () => {
  await render();
  expect(node.querySelector('nav')).not.toBeNull();
  let finish;
  global.fetch.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  await act(async () => event('SIGNED_IN', { ...session, access_token: 'new-login' }));
  expect(node.querySelector('nav')).toBeNull();
  await act(async () => finish(reply(403, { error: 'not_owner' })));
  expect(node.textContent).toContain('Owner access required');
});

test('a failed saved landing can only fall back to a separately authorized overview', async () => {
  localStorage.setItem('movo.owner.landing.v1', 'support');
  global.fetch.mockResolvedValueOnce(reply(503, {})).mockResolvedValueOnce(reply(403, { error: 'not_owner' }));
  await render();
  expect(global.fetch.mock.calls.map(([url]) => url.split('view=')[1])).toEqual(['support', 'overview']);
  expect(node.querySelector('nav')).toBeNull();
  expect(node.textContent).toContain('Owner access required');
});

test('changing grant recipients requires fresh confirmation and moves focus to the editor', async () => {
  localStorage.setItem('movo.owner.landing.v1', 'users');
  const users = ['first','second'].map(id => ({ id, email: id + '@example.test', verified: true }));
  global.fetch.mockResolvedValueOnce(reply(200, { users }));
  await render();
  const manage = node.querySelectorAll('td button');
  await act(async () => manage[0].click());
  await click('.occ-grant-form input[type=checkbox]');
  expect(node.querySelector('.occ-grant-form input[type=checkbox]').checked).toBe(true);
  await act(async () => manage[1].click());
  expect(node.querySelector('.occ-grant-form input[type=checkbox]').checked).toBe(false);
  expect(document.activeElement).toBe(node.querySelector('.occ-edit h3'));
  await click('[aria-label="Close grant form"]');
  expect(document.activeElement).toBe(manage[1]);
});
