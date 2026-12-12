import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { supabase } from '../lib/supabaseClient';
import OwnerAccess from './OwnerAccess';

jest.mock('../lib/supabaseClient', () => ({
  supabase: { auth: {
    signInWithOtp: jest.fn(),
    verifyOtp: jest.fn(),
    mfa: { listFactors: jest.fn(), enroll: jest.fn(), challengeAndVerify: jest.fn() },
  } },
}));

global.IS_REACT_ACT_ENVIRONMENT = true;
const { auth } = supabase;
let node, root;
const field = () => node.querySelector('input');
const code = () => node.querySelector('input[autocomplete="one-time-code"]');
const enter = (input, value) => act(() => {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
});
const submit = () => act(async () => {
  node.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
});
const render = (stage, actions = {}) => act(async () => {
  root.render(<OwnerAccess stage={stage} {...actions} />);
});
beforeEach(() => {
  node = document.createElement('div');
  document.body.appendChild(node);
  root = createRoot(node);
  auth.signInWithOtp.mockResolvedValue({ data: { user: null, session: null }, error: null });
  auth.verifyOtp.mockResolvedValue({ data: { user: { id: 'owner' }, session: { user: { id: 'owner' }, access_token: 'fixture' } }, error: null });
});
afterEach(() => {
  act(() => root.unmount());
  node.remove();
  jest.useRealTimers();
});

test('submitting the code form verifies the original address instead of sending another email', async () => {
  await render('email');
  enter(field(), ' owner@example.test ');
  await submit();
  expect(auth.signInWithOtp).toHaveBeenCalledWith({ email: 'owner@example.test', options: { shouldCreateUser: false } });
  enter(code(), '000 012');
  await submit();
  expect(auth.signInWithOtp).toHaveBeenCalledTimes(1);
  expect(auth.verifyOtp).toHaveBeenCalledWith({ email: 'owner@example.test', type: 'email', token: '000012' });
});

const button = label => [...node.querySelectorAll('button')].find(b => label.test(b.textContent));
const click = label => act(async () => { button(label).click(); });
const alertMessage = () => node.querySelector('[role="alert"]')?.textContent;
const startEmail = async () => {
  await render('email');
  enter(field(), 'owner@example.test');
  await submit();
};

test('changing addresses clears the previous code and keeps its cooldown in place', async () => {
  await startEmail();
  expect(node.querySelector('[type=email]')).toBeNull();
  expect(document.activeElement).toBe(code());
  enter(code(), '123456');
  await click(/Change email/i);
  expect(code()).toBeNull();
  expect(document.activeElement).toBe(field());
  await submit();
  expect(auth.signInWithOtp).toHaveBeenCalledTimes(1);
  enter(field(), 'second@example.test');
  await submit();
  expect(code().value).toBe('');
  expect(node.textContent).not.toContain('owner@example.test');
  enter(code(), '12-34-56-78');
  await submit();
  expect(auth.verifyOtp).toHaveBeenCalledWith({ email: 'second@example.test', token: '12345678', type: 'email' });
});

test('resend becomes available after a minute, clears the stale code and restarts the timer', async () => {
  jest.useFakeTimers();
  await startEmail();
  enter(code(), '123456');
  act(() => { jest.advanceTimersByTime(59000); });
  expect(button(/resend/i).disabled).toBe(true);
  act(() => { jest.advanceTimersByTime(1000); });
  await click(/resend/i);
  expect(auth.signInWithOtp).toHaveBeenCalledTimes(2);
  expect(auth.signInWithOtp).toHaveBeenLastCalledWith({ email: 'owner@example.test', options: { shouldCreateUser: false } });
  expect(button(/resend/i).disabled).toBe(true);
  expect(code().value).toBe('');
  expect(document.activeElement).toBe(code());
});

test('invalid addresses and duplicate submissions cannot trigger extra emails', async () => {
  await render('email');
  enter(field(), 'owner@');
  await submit();
  expect(auth.signInWithOtp).not.toHaveBeenCalled();
  expect(field().getAttribute('aria-invalid')).toBe('true');
  let finish;
  auth.signInWithOtp.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
  enter(field(), 'owner@example.test');
  await submit();
  await submit();
  expect(auth.signInWithOtp).toHaveBeenCalledTimes(1);
  expect(node.querySelector('[type=submit]').disabled).toBe(true);
  await act(async () => finish({ data: null, error: { status: 429, message: 'sensitive-detail' } }));
  expect(alertMessage()).toMatch(/wait/i);
  expect(node.textContent).not.toContain('sensitive-detail');
  expect(node.querySelector('[type=submit]').disabled).toBe(true);
});

test('rejects malformed and overlong codes without truncation and recovers from an expired code', async () => {
  await startEmail();
  for (const value of ['12345', '123456789', '12345a']) {
    enter(code(), value);
    await submit();
    expect(auth.verifyOtp).not.toHaveBeenCalled();
  }
  auth.verifyOtp.mockResolvedValueOnce({ data: null, error: { code: 'otp_expired', message: 'sensitive-detail' } });
  enter(code(), '012345');
  await submit();
  expect(alertMessage()).toMatch(/expired/i);
  expect(node.textContent).not.toContain('sensitive-detail');
  expect(document.activeElement).toBe(code());
  expect(code().value).toBe('');
  enter(code(), '123456');
  expect(alertMessage()).toBeUndefined();
  await submit();
  expect(auth.verifyOtp).toHaveBeenCalledTimes(2);
});

const { mfa } = auth;
const verified = { id: 'existing', status: 'verified', factor_type: 'totp' };
const factors = (...totp) => ({ data: { all: totp, totp, phone: [] }, error: null });
const setup = {
  data: { id: 'new', type: 'totp', totp: { qr_code: 'data:image/svg+xml;utf-8,<svg/>', secret: 'EXAMPLEKEY' } },
  error: null,
};

test('uses only a verified authenticator and submits exactly six digits', async () => {
  mfa.listFactors.mockResolvedValue(factors({ id: 'pending', status: 'unverified' }, verified));
  mfa.challengeAndVerify.mockRejectedValueOnce(new Error('sensitive-detail'));
  await render('mfa');
  expect(mfa.enroll).not.toHaveBeenCalled();
  expect(document.activeElement).toBe(code());
  enter(code(), '1234567');
  await submit();
  expect(mfa.challengeAndVerify).not.toHaveBeenCalled();
  enter(code(), '000 123');
  await submit();
  expect(mfa.challengeAndVerify).toHaveBeenCalledWith({ factorId: 'existing', code: '000123' });
  expect(alertMessage()).toBeTruthy();
  expect(node.textContent).not.toContain('sensitive-detail');
  expect(code().value).toBe('');
});

test('setup requires an explicit action and hides the manual key until requested', async () => {
  mfa.listFactors.mockResolvedValue(factors());
  mfa.enroll.mockResolvedValue(setup);
  mfa.challengeAndVerify.mockResolvedValue({ data: { access_token: 'fixture' }, error: null });
  await render('mfa');
  expect(mfa.enroll).not.toHaveBeenCalled();
  expect(code()).toBeNull();
  await click(/Set up authenticator/i);
  expect(mfa.enroll).toHaveBeenCalledTimes(1);
  expect(mfa.enroll).toHaveBeenCalledWith({ factorType: 'totp' });
  expect(node.querySelector('img').getAttribute('src')).toBe(setup.data.totp.qr_code);
  expect(node.textContent).not.toContain('EXAMPLEKEY');
  await act(async () => {
    const toggled = new Promise(resolve => node.querySelector('details').addEventListener('toggle', resolve, { once: true }));
    node.querySelector('summary').click();
    await toggled;
  });
  expect(node.textContent).toContain('EXAMPLEKEY');
  enter(code(), '987654');
  await submit();
  expect(mfa.challengeAndVerify).toHaveBeenCalledWith({ factorId: 'new', code: '987654' });
  expect(node.querySelector('img')).toBeNull();
  expect(node.textContent).not.toContain('EXAMPLEKEY');
});

test('rechecks for an authenticator enrolled in another tab before setup', async () => {
  mfa.listFactors.mockResolvedValueOnce(factors()).mockResolvedValue(factors(verified));
  await render('mfa');
  await click(/Set up authenticator/i);
  expect(mfa.enroll).not.toHaveBeenCalled();
  expect(code()).not.toBeNull();
});

test('failed factor lookup cannot start enrollment and can be retried', async () => {
  mfa.listFactors.mockResolvedValueOnce({ data: null, error: { message: 'sensitive-detail' } }).mockResolvedValue(factors(verified));
  await render('mfa');
  expect(alertMessage()).toBeTruthy();
  expect(node.textContent).not.toContain('sensitive-detail');
  expect(button(/Set up authenticator/i)).toBeUndefined();
  await click(/try again/i);
  expect(mfa.enroll).not.toHaveBeenCalled();
  expect(code()).not.toBeNull();
});

test('a setup request cannot enroll after sign-out while the factor check is pending', async () => {
  let finish;
  mfa.listFactors.mockResolvedValueOnce(factors()).mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
  await render('mfa');
  await click(/Set up authenticator/i);
  await render('email');
  await act(async () => finish(factors()));
  expect(mfa.enroll).not.toHaveBeenCalled();
  expect(field().type).toBe('email');
});

test('recovery actions are specific to the session state and never trigger MFA', async () => {
  const actions = { onSignOut: jest.fn(), onRetry: jest.fn() };
  for (const stage of ['checking', 'unconfigured', 'denied', 'expired', 'unavailable']) {
    await render(stage, actions);
    expect(field()).toBeNull();
    expect(mfa.listFactors).not.toHaveBeenCalled();
    if (stage === 'unavailable') await click(/try again/i);
    if (stage === 'denied' || stage === 'expired') await click(/sign out|sign in again|switch account/i);
  }
  expect(actions.onSignOut).toHaveBeenCalledTimes(2);
  expect(actions.onRetry).toHaveBeenCalledTimes(1);
});
