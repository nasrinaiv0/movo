/* One referral award per device: the server side (api/referrals/activate.js) with Google's answer simulated. */
const { createHash } = require('node:crypto');

const mockDecode = jest.fn();
jest.mock('googleapis', () => ({ google: { auth: { GoogleAuth: function GoogleAuth() {} },
  playintegrity: () => ({ v1: { decodeIntegrityToken: (...args) => mockDecode(...args) } }) } }));
const mockClients = jest.fn();
jest.mock('../../api/lib/referralAuth', () => ({
  gate: () => true, clients: (...args) => mockClients(...args),
  send: (res, status, body) => { res.statusCode = status; res.body = body; return res; },
}));
const activate = require('../../api/referrals/activate');

const CHALLENGE = 'c'.repeat(64);
const DEVICE = 'd'.repeat(64);
const hash = (text, form = 'hex') => createHash('sha256').update(text, 'utf8').digest(form);
let rpc;
// What Google reports for a genuine MOVO install that signed `text`.
const signed = text => mockDecode.mockResolvedValue({ data: { tokenPayloadExternal: {
  requestDetails: { requestPackageName: 'com.nasrinai.movo', requestHash: hash(text, 'base64url'), timestampMillis: String(Date.now()) },
  appIntegrity: { packageName: 'com.nasrinai.movo', appRecognitionVerdict: 'PLAY_RECOGNIZED', certificateSha256Digest: ['cert'] },
  deviceIntegrity: { deviceRecognitionVerdict: ['MEETS_DEVICE_INTEGRITY'] }, accountDetails: { appLicensingVerdict: 'LICENSED' },
} } });
const send = async extra => {
  const res = {};
  await activate({ body: { challengeId: '01234567-aaaa-4aaa-aaaa-0123456789ab', challenge: CHALLENGE, platform: 'android',
    format: 'google-play-integrity-standard', token: 't'.repeat(100), keyId: 'key', deviceId: DEVICE, ...extra } }, res);
  return res;
};
beforeEach(() => {
  jest.spyOn(console, 'error').mockImplementation(() => {});
  process.env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON = '{}';
  process.env.GOOGLE_PLAY_INTEGRITY_CERT_SHA256 = 'cert';
  rpc = jest.fn().mockResolvedValue({ data: { awarded: true, deviceUsed: false }, error: null });
  const row = { referred_id: 'user', challenge_hash: hash(CHALLENGE), used_at: null, expires_at: new Date(Date.now() + 60000).toISOString() };
  const query = { select: () => query, eq: () => query, maybeSingle: async () => ({ data: row, error: null }) };
  mockClients.mockResolvedValue({ userId: 'user', admin: { from: () => query, rpc } });
});
afterEach(() => { jest.restoreAllMocks(); mockDecode.mockReset(); delete process.env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON; delete process.env.GOOGLE_PLAY_INTEGRITY_CERT_SHA256; });

test('a genuine proof records the device it was signed with, as a hash', async () => {
  signed(`${CHALLENGE}.${DEVICE}`);
  const res = await send();
  expect(res.statusCode).toBe(200);
  expect(res.body).toEqual({ verified: true, awarded: true, deviceUsed: false });
  const [name, args] = rpc.mock.calls[0];
  expect(name).toBe('movo_record_native_referral');
  expect(args.p_device_hash).toBe(hash(`movo-referral-device:android:${DEVICE}`));
  expect(args.p_device_hash).not.toBe(DEVICE);
});

test('a device changed after signing, or left out of the signed text, is refused', async () => {
  signed(`${CHALLENGE}.${DEVICE}`);
  expect((await send({ deviceId: 'e'.repeat(64) })).statusCode).toBe(403);
  signed(CHALLENGE);
  expect((await send()).statusCode).toBe(403);
  expect(rpc).not.toHaveBeenCalled();
});

test('an app without a device identifier is asked to update; nothing is checked or used up', async () => {
  for (const deviceId of [undefined, '', 'short', 'D'.repeat(64), 5]) {
    const res = await send({ deviceId });
    expect([res.statusCode, res.body]).toEqual([409, { error: 'referral_update_required' }]);
  }
  expect(mockDecode).not.toHaveBeenCalled();
  expect(rpc).not.toHaveBeenCalled();
});
