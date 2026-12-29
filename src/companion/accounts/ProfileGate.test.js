import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { nativeAuthenticate, nativeAuthenticateDeviceOwner, nativeBiometricStatus } from '../../lib/native';
import { unlockProfile } from './protection';
import ProfileGate from './ProfileGate';

jest.mock('../../lib/native', () => ({ nativeAuthenticate: jest.fn(), nativeAuthenticateDeviceOwner: jest.fn(), nativeBiometricStatus: jest.fn() }));
jest.mock('./protection', () => ({ unlockProfile: jest.fn() }));
global.IS_REACT_ACT_ENVIRONMENT = true;
let host, root;
const logout = jest.fn();
beforeEach(() => {
  jest.resetAllMocks();
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => { act(() => root.unmount()); host.remove(); });
const show = (type = 'biometric') => {
  nativeBiometricStatus.mockResolvedValue({ available:true, type });
  return act(async () => { root.render(<ProfileGate owner="private-owner" logout={logout} />); });
};

test.each([['faceId','Face ID'], ['touchId','Touch ID'], ['biometric','Verify your identity']])(
  '%s offers a named, private verification action and recovers after cancellation', async (type, label) => {
    await show(type);
    expect(host.querySelector('h1')?.textContent).toMatch(/MOVO is locked/i);
    expect(host.textContent).not.toContain('private-owner');
    const verify = host.querySelector('.primary-button');
    expect(verify.textContent).toContain(label);
    expect(host.textContent).not.toMatch(/passcode/i);
    let answer;
    nativeAuthenticate.mockReturnValueOnce(new Promise(resolve => { answer = resolve; }));
    act(() => { verify.click(); verify.click(); });
    expect(nativeAuthenticate).toHaveBeenCalledTimes(1);
    expect(verify.disabled).toBe(true);
    expect(host.querySelector('.link-button').disabled).toBe(true);
    await act(async () => { answer(false); });
    expect(unlockProfile).not.toHaveBeenCalled();
    expect(host.querySelector('[role="status"]')?.textContent).toMatch(/try again/i);
    nativeAuthenticate.mockResolvedValueOnce(true);
    await act(async () => { verify.click(); });
    expect(unlockProfile).toHaveBeenCalledWith('private-owner');
    expect(logout).not.toHaveBeenCalled();
  }
);

test('leaving the protected session invalidates an outstanding prompt', async () => {
  await show();
  let answer;
  nativeAuthenticate.mockReturnValueOnce(new Promise(resolve => { answer = resolve; }));
  act(() => host.querySelector('.primary-button').click());
  act(() => root.render(null));
  await act(async () => { answer(true); });
  expect(unlockProfile).not.toHaveBeenCalled();
});

test('log out still requires a separate confirmation', async () => {
  await show();
  await act(async () => { host.querySelector('.link-button').click(); });
  expect(logout).not.toHaveBeenCalled();
  expect(document.body.textContent).toContain('Log out of MOVO?');
  await act(async () => { document.querySelector('.confirm-cancel').click(); });
  expect(logout).not.toHaveBeenCalled();
});

test('Face ID and the iOS passcode option use separate system policies and serialize prompts', async () => {
  nativeBiometricStatus.mockResolvedValue({ available:true, type:'faceId', deviceOwnerAvailable:true });
  await act(async () => { root.render(<ProfileGate owner="account-a" logout={logout} />); });
  const face = host.querySelector('.primary-button');
  const passcode = host.querySelector('.device-passcode');
  expect(face.textContent).toContain('Face ID');
  expect(passcode.textContent).toMatch(/device passcode/i);
  expect(host.querySelector('input')).toBeNull();
  let finish;
  nativeAuthenticateDeviceOwner.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
  act(() => { passcode.click(); face.click(); });
  expect(nativeAuthenticateDeviceOwner).toHaveBeenCalledTimes(1);
  expect(nativeAuthenticate).not.toHaveBeenCalled();
  expect(face.disabled && passcode.disabled).toBe(true);
  await act(async () => { finish(false); });
  expect(unlockProfile).not.toHaveBeenCalled();
  nativeAuthenticate.mockResolvedValueOnce(true);
  await act(async () => { face.click(); });
  expect(nativeAuthenticate).toHaveBeenCalledTimes(1);
  expect(unlockProfile).toHaveBeenCalledWith('account-a');
});

test('iOS can verify the owner during biometric lockout and drops a late result after switching', async () => {
  nativeBiometricStatus.mockResolvedValue({ available:false, type:'faceId', deviceOwnerAvailable:true });
  await act(async () => { root.render(<ProfileGate owner="account-a" logout={logout} />); });
  const passcode = host.querySelector('.primary-button');
  expect(passcode.textContent).toMatch(/device passcode/i);
  expect(host.textContent).not.toContain('Face ID');
  nativeAuthenticateDeviceOwner.mockResolvedValueOnce(true);
  await act(async () => { passcode.click(); });
  expect(unlockProfile).toHaveBeenCalledWith('account-a');
  let finish;
  nativeAuthenticateDeviceOwner.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
  act(() => { passcode.click(); });
  await act(async () => { root.render(<ProfileGate owner="account-b" logout={logout} />); });
  await act(async () => { finish(true); });
  expect(unlockProfile).toHaveBeenCalledTimes(1);
  expect(host.querySelector('.primary-button').disabled).toBe(false);
  expect(nativeAuthenticate).not.toHaveBeenCalled();
});

test('a successful passcode response while the app is hidden leaves the account locked', async () => {
  nativeBiometricStatus.mockResolvedValue({ available:true, type:'touchId', deviceOwnerAvailable:true });
  await act(async () => { root.render(<ProfileGate owner="account-a" logout={logout} />); });
  let finish;
  nativeAuthenticateDeviceOwner.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
  act(() => { host.querySelector('.device-passcode').click(); });
  const visibility = jest.spyOn(document, 'hidden', 'get').mockReturnValue(true);
  try {
    await act(async () => { finish(true); });
    expect(unlockProfile).not.toHaveBeenCalled();
    expect(host.querySelector('.device-passcode').disabled).toBe(false);
  } finally { visibility.mockRestore(); }
});
