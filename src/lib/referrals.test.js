import {
  activateNativeReferral, captureReferralFromUrl, claimReferralCode, clearPendingReferralCode, downloadUrl,
  normalizeReferralCode, pendingReferralCode, pendingReferralSubmission, redeemReferralPoints, savePendingReferralCode, submitPendingReferral, trialReferralCode,
} from './referrals';
import { AppAttest } from '@capgo/capacitor-app-attest';
import { isNativeApp } from './platform';
import { MovoNative } from './native';

jest.mock('@capgo/capacitor-app-attest', () => ({
  AppAttest: { isSupported: jest.fn(), prepare: jest.fn(), createAttestation: jest.fn() }
}));
jest.mock('./native', () => ({ MovoNative: { referralDevice: jest.fn() } }));
jest.mock('./platform', () => ({ apiUrl: value => value, appOrigin: () => 'https://movo.nasrinai.com', isNativeApp: jest.fn() }));

const session = { access_token: 'test', user: { id: 'user1' } };
const ok = data => ({ ok: true, json: async () => data });
const DEVICE = 'd'.repeat(64);
beforeEach(() => { MovoNative.referralDevice.mockResolvedValue({ id: DEVICE }); });
afterEach(() => { jest.clearAllMocks(); delete global.fetch; window.localStorage.clear(); });

test('referral codes are M + five characters; case and spaces do not matter', () => {
  expect(normalizeReferralCode('M78038')).toBe('M78038');
  expect(normalizeReferralCode(' m78 038 ')).toBe('M78038');
  expect(normalizeReferralCode('MK7Q2Z')).toBe('MK7Q2Z');
  // Too short, too long, wrong prefix, I/O (look like 1/0), symbols, or not text.
  ['M7803', 'M780381', 'X78038', 'MI7803', 'MO7803', 'M78-38', '', null, 78038].forEach(value => expect(normalizeReferralCode(value)).toBeNull());
});

test('the free month sends a short code, an older 24-character code, nothing, or refuses', () => {
  expect(trialReferralCode('m78038')).toBe('M78038');
  expect(trialReferralCode('ABCDEF0123456789ABCDEF01')).toBe('abcdef0123456789abcdef01');
  expect(trialReferralCode('   ')).toBe('');
  expect(trialReferralCode(undefined)).toBe('');
  expect(trialReferralCode('a'.repeat(64))).toBeNull();
  expect(trialReferralCode('hello')).toBeNull();
});

test('download links are per platform and carry only a valid code', () => {
  expect(downloadUrl('ios', 'm78038')).toBe('https://movo.nasrinai.com/api/download?platform=ios&ref=M78038');
  expect(downloadUrl('android', 'M78038')).toBe('https://movo.nasrinai.com/api/download?platform=android&ref=M78038');
  expect(downloadUrl('android', '<script>')).toBe('https://movo.nasrinai.com/api/download?platform=android');
});

test('a code that arrives in a download link is kept on this device and removed from the address', () => {
  window.history.replaceState(null, '', '/?download=ios&ref=m78038&tab=home#top');
  expect(captureReferralFromUrl()).toBe('M78038');
  expect(pendingReferralCode()).toBe('M78038');
  expect(window.location.search).toBe('?tab=home');
  expect(window.location.hash).toBe('#top');
  clearPendingReferralCode();
  expect(pendingReferralCode()).toBe('');
  window.history.replaceState(null, '', '/?ref=not-a-code');
  expect(captureReferralFromUrl()).toBeNull();
  expect(pendingReferralCode()).toBe('');
  expect(window.location.search).toBe('');
  window.history.replaceState(null, '', '/');
});

test('claiming sends only the code; the server decides the link and any reward', async () => {
  global.fetch = jest.fn().mockResolvedValue(ok({ claimed: true }));
  await claimReferralCode(session, 'M78038');
  const [url, request] = global.fetch.mock.calls[0];
  expect(url).toBe('/api/referrals/claim');
  expect(JSON.parse(request.body)).toEqual({ code: 'M78038' });
  expect(request.headers.Authorization).toBe('Bearer test');
});

test('a refused claim reports the server reason as its code', async () => {
  global.fetch = jest.fn().mockResolvedValue({ ok: false, json: async () => ({ error: 'too_many_attempts' }) });
  await expect(claimReferralCode(session, 'M78038')).rejects.toMatchObject({ code: 'too_many_attempts' });
});

test('web, non-referred accounts and switched-off points never ask the device for proof', async () => {
  isNativeApp.mockReturnValue(false);
  global.fetch = jest.fn();
  expect(await activateNativeReferral(session)).toBe(false);
  expect(global.fetch).not.toHaveBeenCalled();
  isNativeApp.mockReturnValue(true);
  global.fetch = jest.fn().mockResolvedValue(ok({ pointsEnabled: true, pendingNativeProof: false }));
  expect(await activateNativeReferral(session)).toBe(false);
  global.fetch = jest.fn().mockResolvedValue(ok({ pointsEnabled: false, pendingNativeProof: true }));
  expect(await activateNativeReferral(session)).toBe(false);
  expect(AppAttest.prepare).not.toHaveBeenCalled();
});

test('native signup proof is generated for a server challenge, never a client-issued reward', async () => {
  isNativeApp.mockReturnValue(true);
  AppAttest.isSupported.mockResolvedValue({ isSupported: true });
  AppAttest.prepare.mockResolvedValue({ keyId: 'native-key' });
  AppAttest.createAttestation.mockResolvedValue({ platform: 'ios', format: 'apple-app-attest', token: 'signed-attestation', keyId: 'native-key' });
  global.fetch = jest.fn()
    .mockResolvedValueOnce(ok({ pointsEnabled: true, pendingNativeProof: true }))
    .mockResolvedValueOnce(ok({ projectNumber: '12345678901', challenge: 'c'.repeat(64), challengeId: '01234567-aaaa-4aaa-aaaa-0123456789ab' }))
    .mockResolvedValueOnce(ok({ verified: true, awarded: true }));
  expect(await activateNativeReferral(session)).toBe('awarded');
  expect(AppAttest.prepare).toHaveBeenCalledWith({ cloudProjectNumber: '12345678901' });
  expect(AppAttest.createAttestation).toHaveBeenCalledWith(expect.objectContaining({ keyId: 'native-key', challenge: `${'c'.repeat(64)}.${DEVICE}` }));
  const body = JSON.parse(global.fetch.mock.calls[2][1].body);
  expect(body.points).toBeUndefined();
  expect(body.challenge).toBe('c'.repeat(64));
  expect(body.deviceId).toBe(DEVICE);
  expect(body.platform).toBe('ios');
});

// The production build runs these tests with the live settings present, so each case states its own.
test('the server verifier refuses web tokens and unsigned client declarations', async () => {
  const { verify } = require('../../api/lib/verifyReferralIntegrity');
  const names = ['APPLE_TEAM_ID', 'GOOGLE_PLAY_SERVICE_ACCOUNT_JSON', 'GOOGLE_PLAY_INTEGRITY_CERT_SHA256'];
  const saved = names.map(name => [name, process.env[name]]);
  const ios = extra => verify({ platform: 'ios', format: 'apple-app-attest', token: 'x'.repeat(90), challenge: 'a', keyId: 'fake', ...extra });
  try {
    names.forEach(name => { delete process.env[name]; });
    await expect(verify({ platform: 'web', format: 'web-fallback', token: 'x'.repeat(90), challenge: 'a' })).rejects.toThrow('unsupported_attestation');
    await expect(ios()).rejects.toThrow('attestation_not_configured');
    await expect(verify({ platform: 'android', format: 'google-play-integrity-standard', token: 'x'.repeat(90), challenge: 'a' })).rejects.toThrow('attestation_not_configured');
    // With the Team ID set, a made-up key or statement is still refused.
    process.env.APPLE_TEAM_ID = 'ABCDE12345';
    await expect(ios()).rejects.toThrow('invalid_ios_key');
    await expect(ios({ keyId: 'k'.repeat(44) })).rejects.toThrow('invalid_ios_attestation');
  } finally {
    saved.forEach(([name, value]) => { if (value === undefined) delete process.env[name]; else process.env[name] = value; });
  }
});

test('an install code is prefilled, and an explicitly submitted code survives sign-in', () => {
  savePendingReferralCode('M78038');
  expect(pendingReferralCode()).toBe('M78038');
  expect(pendingReferralSubmission()).toBe('');
  savePendingReferralCode('M78038', { submitAfterSignIn: true });
  expect(pendingReferralSubmission()).toBe('M78038');
  savePendingReferralCode('M78039');
  expect(pendingReferralSubmission()).toBe('');
  clearPendingReferralCode();
  expect(pendingReferralCode()).toBe('');
});

test('a redemption retry sends the same request id and tier after losing the first response', async () => {
  global.fetch = jest.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(ok({ redeemedMonths: 1 }));
  await expect(redeemReferralPoints(session, 'pro_plus')).rejects.toThrow('offline');
  await redeemReferralPoints(session, 'pro_plus');
  const [url, first] = global.fetch.mock.calls[0];
  expect(url).toBe('/api/referrals/redeem');
  const body = JSON.parse(first.body);
  expect(body).toMatchObject({ months: 1, tier: 'pro_plus', requestId: expect.stringMatching(/^[0-9a-f-]{36}$/) });
  expect(JSON.parse(global.fetch.mock.calls[1][1].body)).toEqual(body);
  await redeemReferralPoints(session, 'pro_plus');
  expect(JSON.parse(global.fetch.mock.calls[2][1].body).requestId).not.toBe(body.requestId);
});

test('a scanned code is claimed once after sign-in, then the app is verified for the points', async () => {
  isNativeApp.mockReturnValue(true);
  AppAttest.isSupported.mockResolvedValue({ isSupported: true });
  AppAttest.prepare.mockResolvedValue({ keyId: 'key' });
  AppAttest.createAttestation.mockResolvedValue({ platform: 'android', format: 'google-play-integrity-standard', token: 'proof', keyId: 'key' });
  const answers = {
    '/api/referrals/claim': { claimed: true },
    '/api/referrals/status': { pointsEnabled: true, pendingNativeProof: true },
    '/api/referrals/challenge': { challengeId: 'id', challenge: 'c' },
    '/api/referrals/activate': { verified: true, awarded: true },
  };
  global.fetch = jest.fn(async url => ok(answers[url]));
  expect(await submitPendingReferral(session)).toBe('none');
  expect(global.fetch).not.toHaveBeenCalled();
  savePendingReferralCode('M78038', { submitAfterSignIn: true });
  expect(await submitPendingReferral(session)).toBe('awarded');
  expect(global.fetch.mock.calls.map(call => call[0])).toEqual(Object.keys(answers));
  expect(pendingReferralCode()).toBe('');
  expect(await submitPendingReferral(session)).toBe('none');
});

test('a claimed code counts as added even when the app cannot be verified yet', async () => {
  isNativeApp.mockReturnValue(false);
  global.fetch = jest.fn(async () => ok({ claimed: true }));
  savePendingReferralCode('M78038', { submitAfterSignIn: true });
  expect(await submitPendingReferral(session)).toBe('claimed');
  expect(pendingReferralCode()).toBe('');
});

test.each(['own_referral_code', 'already_referred', 'account_not_new', 'already_purchased', 'invalid_referral_code'])(
  'a final answer (%s) is not sent again on every launch', async error => {
    global.fetch = jest.fn(async () => ({ ok: false, json: async () => ({ error }) }));
    savePendingReferralCode('M78038', { submitAfterSignIn: true });
    expect(await submitPendingReferral(session)).toBe('refused');
    expect(await submitPendingReferral(session)).toBe('none');
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });

test.each(['too_many_attempts', 'verified_account_required', 'referral_service_unavailable'])(
  'a temporary problem (%s) keeps the code for the next launch', async error => {
    global.fetch = jest.fn(async () => ({ ok: false, json: async () => ({ error }) }));
    savePendingReferralCode('M78038', { submitAfterSignIn: true });
    await expect(submitPendingReferral(session)).rejects.toThrow(error);
    expect(pendingReferralSubmission()).toBe('M78038');
  });

test('a check already running from sign-in does not swallow the check that follows a new code', async () => {
  isNativeApp.mockReturnValue(true);
  AppAttest.isSupported.mockResolvedValue({ isSupported: true });
  AppAttest.prepare.mockResolvedValue({ keyId: 'key' });
  AppAttest.createAttestation.mockResolvedValue({ platform: 'android', format: 'google-play-integrity-standard', token: 'proof', keyId: 'key' });
  let answerFirstStatus;
  const first = new Promise(resolve => { answerFirstStatus = resolve; });
  let statusCalls = 0;
  global.fetch = jest.fn(url => {
    if (url === '/api/referrals/status') {
      statusCalls += 1;
      return statusCalls === 1 ? first : Promise.resolve(ok({ pointsEnabled: true, pendingNativeProof: true }));
    }
    if (url === '/api/referrals/claim') return Promise.resolve(ok({ claimed: true }));
    if (url === '/api/referrals/challenge') return Promise.resolve(ok({ challengeId: 'id', challenge: 'c' }));
    return Promise.resolve(ok({ verified: true, awarded: false }));
  });
  const atSignIn = activateNativeReferral(session);
  savePendingReferralCode('M78038', { submitAfterSignIn: true });
  const submitted = submitPendingReferral(session);
  setTimeout(() => answerFirstStatus(ok({ pointsEnabled: true, pendingNativeProof: false })), 20);
  expect(await atSignIn).toBe(false);
  // Held for review: confirmed, but no points were added.
  expect(await submitted).toBe('review');
});

test('without a device identifier no challenge is asked for; a device already used says so', async () => {
  isNativeApp.mockReturnValue(true);
  AppAttest.isSupported.mockResolvedValue({ isSupported: true });
  AppAttest.prepare.mockResolvedValue({ keyId: 'key' });
  AppAttest.createAttestation.mockResolvedValue({ platform: 'ios', format: 'apple-app-attest', token: 'proof', keyId: 'key' });
  const answers = {
    '/api/referrals/status': { pointsEnabled: true, pendingNativeProof: true },
    '/api/referrals/challenge': { challengeId: 'id', challenge: 'c' },
    '/api/referrals/activate': { verified: true, awarded: false, deviceUsed: true },
  };
  global.fetch = jest.fn(async url => ok(answers[url]));
  MovoNative.referralDevice.mockRejectedValueOnce(new Error('referral_device_unavailable'));
  expect(await activateNativeReferral(session)).toBe(false);
  expect(global.fetch).toHaveBeenCalledTimes(1);
  expect(await activateNativeReferral(session)).toBe('device_used');
});
