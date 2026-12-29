import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { nativeAuthenticate, nativeAuthenticateDeviceOwner, nativeBiometricStatus } from '../../lib/native';
import { lockState, verifyPasscode, unlockWithBiometric } from '../../lib/appLock';
import { unlockProfile } from './protection';
import ProfileGate from './ProfileGate';
import LockScreen from '../../components/LockScreen';

jest.mock('../../lib/native', () => ({ nativeAuthenticate: jest.fn(), nativeAuthenticateDeviceOwner: jest.fn(), nativeBiometricStatus: jest.fn() }));
jest.mock('../../lib/appLock', () => ({ lockState:jest.fn(), verifyPasscode:jest.fn(), unlockWithBiometric:jest.fn() }));
jest.mock('./protection', () => ({ unlockProfile: jest.fn() }));
global.IS_REACT_ACT_ENVIRONMENT = true;
let host, root;
const logout = jest.fn();
function expectLockArt() {
  const mascot = host.querySelector('.lock-mascot');
  expect(mascot.getAttribute('aria-hidden')).toBe('true');
  const portraits = [...mascot.querySelectorAll('img')];
  expect(portraits).toHaveLength(5);
  expect(new Set(portraits.map(image => image.getAttribute('src'))).size).toBe(5);
  expect(portraits.every(image => image.alt === '')).toBe(true);
  expect(mascot.querySelector('.lock-aries .lock-glasses')).not.toBeNull();
  const brand = host.querySelector('.lock-brand');
  expect(brand.textContent).toBe('MOVO');
  expect(brand.compareDocumentPosition(mascot) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  const choices = host.querySelector('.lock-choices');
  expect(mascot.compareDocumentPosition(choices) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(choices.querySelectorAll('button')).toHaveLength(2);
  expect(host.querySelector('.movo-mark').getAttribute('width')).toBe('76');
}
beforeEach(() => {
  jest.resetAllMocks();
  lockState.mockReturnValue({ enabled:false });
  nativeAuthenticateDeviceOwner.mockResolvedValue(false);
  nativeBiometricStatus.mockResolvedValue({ available:false });
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => { act(() => root.unmount()); host.remove(); });
const show = (type = 'biometric') => {
  nativeBiometricStatus.mockResolvedValue({ available:true, type });
  return act(async () => { root.render(<ProfileGate owner="private-owner" logout={logout} />); });
};

test.each([['faceId','Face ID'], ['touchId','Touch ID'], ['biometric','Biometrics']])(
  '%s offers a named, private verification action and recovers after cancellation', async (type, label) => {
    await show(type);
    expect(host.querySelector('h1')?.textContent).toMatch(/MOVO is locked/i);
    expect(host.textContent).not.toContain('private-owner');
    const verify = host.querySelector('.lock-choice');
    expect(verify.textContent).toBe(label);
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
  act(() => host.querySelector('.lock-choice').click());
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
  expect(nativeAuthenticateDeviceOwner).toHaveBeenCalledTimes(1);
  nativeAuthenticateDeviceOwner.mockClear();
  const face = host.querySelector('.lock-choice');
  const passcode = host.querySelector('.lock-passcode');
  expect(face.textContent).toBe('Face ID');
  expect(face.getAttribute('aria-label')).toBe('Unlock with Face ID');
  expect(passcode.textContent).toBe('Passcode');
  expect(passcode.getAttribute('aria-label')).toBe('Use device passcode');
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
  const passcode = host.querySelector('.lock-choice');
  expect(passcode.textContent).toBe('Passcode');
  expect(passcode.getAttribute('aria-label')).toBe('Use device passcode');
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
  expect(host.querySelector('.lock-choice').disabled).toBe(false);
  expect(nativeAuthenticate).not.toHaveBeenCalled();
});

test('a successful passcode response while the app is hidden leaves the account locked', async () => {
  nativeBiometricStatus.mockResolvedValue({ available:true, type:'touchId', deviceOwnerAvailable:true });
  await act(async () => { root.render(<ProfileGate owner="account-a" logout={logout} />); });
  let finish;
  nativeAuthenticateDeviceOwner.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
  act(() => { host.querySelector('.lock-passcode').click(); });
  const visibility = jest.spyOn(document, 'hidden', 'get').mockReturnValue(true);
  try {
    await act(async () => { finish(true); });
    expect(unlockProfile).not.toHaveBeenCalled();
    expect(host.querySelector('.lock-passcode').disabled).toBe(false);
  } finally { visibility.mockRestore(); }
});

test('iOS offers Face ID on entry once, with no prompt loop after cancellation or a re-render', async () => {
  nativeBiometricStatus.mockResolvedValue({ available:true, type:'faceId', deviceOwnerAvailable:true });
  const showAgain = () => act(async () => {
    root.render(<React.StrictMode><ProfileGate owner="account-a" logout={logout} /></React.StrictMode>);
  });
  await showAgain();
  await showAgain();
  expect(nativeAuthenticateDeviceOwner).toHaveBeenCalledTimes(1);
  expect(unlockProfile).not.toHaveBeenCalled();
  expectLockArt();
  expect(host.querySelector('.lock-pad')).toBeNull();
  nativeAuthenticate.mockResolvedValueOnce(true);
  await act(async () => { host.querySelector('.lock-choice').click(); });
  expect(unlockProfile).toHaveBeenCalledWith('account-a');
});

test('iOS waits for the foreground to start the owner challenge, then unlocks the active profile only', async () => {
  const visibility = jest.spyOn(document, 'hidden', 'get').mockReturnValue(true);
  try {
    nativeBiometricStatus.mockResolvedValue({ available:true, type:'faceId', deviceOwnerAvailable:true });
    nativeAuthenticateDeviceOwner.mockResolvedValue(true);
    await act(async () => { root.render(<ProfileGate owner="account-a" logout={logout} />); });
    expect(nativeAuthenticateDeviceOwner).not.toHaveBeenCalled();
    visibility.mockReturnValue(false);
    await act(async () => { document.dispatchEvent(new Event('visibilitychange')); });
    expect(nativeAuthenticateDeviceOwner).toHaveBeenCalledTimes(1);
    expect(unlockProfile).toHaveBeenCalledWith('account-a');
  } finally { visibility.mockRestore(); }
});

test('the matching MOVO PIN can clear App Lock but cannot authorize the protected profile', async () => {
  const onUnlockApp = jest.fn();
  lockState.mockReturnValue({ enabled:true, ownerId:'account-a', biometric:true, length:4 });
  nativeBiometricStatus.mockResolvedValue({ available:true, type:'faceId', deviceOwnerAvailable:true });
  unlockWithBiometric.mockResolvedValue(false);
  verifyPasscode.mockResolvedValue(true);
  await act(async () => { root.render(<ProfileGate owner="account-a" logout={logout} onUnlockApp={onUnlockApp} />); });
  expect(unlockWithBiometric).toHaveBeenCalledTimes(1);
  expect(nativeAuthenticateDeviceOwner).not.toHaveBeenCalled();
  expect(host.querySelector('.lock-passcode').getAttribute('aria-label')).toBe('Enter MOVO passcode');
  expectLockArt();
  expect(host.querySelector('.lock-pad')).toBeNull();
  expect(host.querySelector('.lock-choice').textContent).toBe('Face ID');
  act(() => host.querySelector('.lock-passcode').click());
  expect(unlockWithBiometric).toHaveBeenCalledTimes(1);
  const keys = [...host.querySelectorAll('.lock-pad button')];
  expect(keys.map(k=>k.textContent)).toEqual(['1','2','3','4','5','6','7','8','9','','0','']);
  expect(keys[9].getAttribute('aria-label')).toContain('Face ID');
  expect(keys[11].getAttribute('aria-label')).toMatch(/delete/i);
  for (const index of [0,1,8,11,2,10]) await act(async () => { keys[index].click(); });
  expect(verifyPasscode).toHaveBeenCalledWith('1230');
  expect(onUnlockApp).toHaveBeenCalledTimes(1);
  expect(unlockProfile).not.toHaveBeenCalled();
});

test('one authorized native biometric can satisfy both enrolled locks without two prompts', async () => {
  const onUnlockApp = jest.fn();
  lockState.mockReturnValue({ enabled:true, ownerId:'account-a', biometric:true, length:6 });
  nativeBiometricStatus.mockResolvedValue({ available:true, type:'faceId', deviceOwnerAvailable:true });
  unlockWithBiometric.mockResolvedValue(true);
  await act(async () => { root.render(<ProfileGate owner="account-a" logout={logout} onUnlockApp={onUnlockApp} />); });
  expect(unlockWithBiometric).toHaveBeenCalledTimes(1);
  expect(onUnlockApp).toHaveBeenCalledTimes(1);
  expect(unlockProfile).toHaveBeenCalledWith('account-a');
  expect(nativeAuthenticateDeviceOwner).not.toHaveBeenCalled();
});

test('another owner’s MOVO passcode is never offered as a profile credential', async () => {
  lockState.mockReturnValue({ enabled:true, ownerId:'account-b', biometric:true, length:4 });
  nativeBiometricStatus.mockResolvedValue({ available:true, type:'faceId', deviceOwnerAvailable:true });
  await act(async () => { root.render(<ProfileGate owner="account-a" logout={logout} onUnlockApp={jest.fn()} />); });
  expect(host.querySelector('.lock-pad')).toBeNull();
  expect(unlockWithBiometric).not.toHaveBeenCalled();
  expect(unlockProfile).not.toHaveBeenCalled();
});

test('automatic cancellation leaves the MOVO keypad ready, and manual retry ignores stale responses', async () => {
  const onUnlockApp = jest.fn();
  lockState.mockReturnValue({ enabled:true, ownerId:'account-a', biometric:true, length:6 });
  nativeBiometricStatus.mockResolvedValue({ available:true, type:'faceId', deviceOwnerAvailable:true });
  unlockWithBiometric.mockResolvedValueOnce(false);
  await act(async () => { root.render(<ProfileGate owner="account-a" logout={logout} onUnlockApp={onUnlockApp} />); });
  act(() => host.querySelector('.lock-passcode').click());
  expect(host.querySelector('.lock-error').textContent).toBe('');
  let finish;
  unlockWithBiometric.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
  const retry = host.querySelector('.lock-alt');
  act(() => { retry.click(); retry.click(); });
  expect(unlockWithBiometric).toHaveBeenCalledTimes(2);
  expect(host.querySelector('.lock-pad button').disabled).toBe(true);
  act(() => root.render(null));
  await act(async () => { finish(true); });
  expect(unlockProfile).not.toHaveBeenCalled();
  expect(onUnlockApp).not.toHaveBeenCalled();
});

test('app-only passcode opens the keypad directly without offering an unenrolled biometric', async () => {
  lockState.mockReturnValue({enabled:true, length:6, biometric:false});
  await act(async () => { root.render(<LockScreen onUnlock={jest.fn()} />); });
  expect(host.querySelector('.lock-choices')).toBeNull();
  expect(host.querySelectorAll('.lock-pad button')).toHaveLength(11);
  expect(unlockWithBiometric).not.toHaveBeenCalled();
});

test('opening the MOVO keypad and going back clears partial digits without another biometric prompt', async () => {
  lockState.mockReturnValue({enabled:true, length:6, biometric:true});
  unlockWithBiometric.mockResolvedValue(false);
  await act(async () => { root.render(<LockScreen onUnlock={jest.fn()} />); });
  expectLockArt();
  act(() => host.querySelector('.lock-passcode').click());
  act(() => host.querySelector('.lock-pad button').click());
  expect(host.querySelectorAll('.lock-dots .on')).toHaveLength(1);
  act(() => host.querySelector('.lock-back').click());
  expectLockArt();
  act(() => host.querySelector('.lock-passcode').click());
  expect(host.querySelectorAll('.lock-dots .on')).toHaveLength(0);
  expect(unlockWithBiometric).toHaveBeenCalledTimes(1);
  expect(verifyPasscode).not.toHaveBeenCalled();
});

test('standalone App Lock names the device biometric and keeps the attempt limit when returning to the group', async () => {
  lockState.mockReturnValue({ enabled:true, length:4, biometric:true });
  nativeBiometricStatus.mockResolvedValue({available:true, type:'faceId', deviceOwnerAvailable:true});
  unlockWithBiometric.mockResolvedValue(false);
  verifyPasscode.mockResolvedValue(false);
  await act(async () => { root.render(<LockScreen onUnlock={jest.fn()} />); });
  expect(host.querySelector('.lock-choice').textContent).toBe('Face ID');
  expect(host.querySelector('.lock-passcode').textContent).toBe('Passcode');
  expect(host.querySelector('.lock-passcode').getAttribute('aria-label')).toBe('Enter MOVO passcode');
  act(() => host.querySelector('.lock-passcode').click());
  for (let digit = 0; digit < 20; digit++) {
    await act(async () => { host.querySelector('.lock-pad button').click(); });
  }
  expect(verifyPasscode).toHaveBeenCalledTimes(5);
  act(() => host.querySelector('.lock-back').click());
  act(() => host.querySelector('.lock-passcode').click());
  act(() => host.querySelector('.lock-pad button').click());
  expect(host.querySelector('.lock-error').textContent).toMatch(/Too many attempts/);
  expect(unlockWithBiometric).toHaveBeenCalledTimes(1);
  expect(nativeAuthenticateDeviceOwner).not.toHaveBeenCalled();
});
