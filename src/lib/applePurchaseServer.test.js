/** @jest-environment node */
const { generateKeyPairSync, verify } = require('node:crypto');
const { AppStoreServerAPIClient, Environment, SignedDataVerifier } = require('@apple/app-store-server-library');
const { appAccountTokenForUser, verifyApple } = require('../../api/lib/purchaseVerification');
const { billingConfigurationIssues } = require('../../api/lib/billingReadiness');
const security = require('../../api/lib/iapSecurity');
const handler = require('../../api/purchases/verify');

jest.mock('../../api/_lib/sessionProbe', () => async (_db, _token, owner) => ({ owner, session: 'a'.repeat(64) }));

const keys = generateKeyPairSync('ec', { namedCurve: 'P-256' });
const pem = keys.privateKey.export({ type: 'pkcs8', format: 'pem' });
const user = 'fictional-customer';
const config = {
  APPLE_IAP_KEY_ID: 'TEST123456', APPLE_IAP_ISSUER_ID: '00000000-0000-0000-0000-000000000001',
  APPLE_APP_ID: '123456', APPLE_IAP_SIGNING_KEY: pem,
};
const original = process.env;
const apple = {
  bundleId: 'com.nasrinai.movo', productId: 'com.nasrinai.movo.pro.monthly.v2',
  transactionId: '10001', originalTransactionId: '10000', type: 'Auto-Renewable Subscription',
  appAccountToken: appAccountTokenForUser(user), signedDate: Date.now(), purchaseDate: Date.now(),
  expiresDate: Date.now() + 3600000, price: 9000, environment: Environment.SANDBOX,
};
const ok = { ok: true, json: async () => ({ signedTransactionInfo: 'from-server' }) };
let request, decoded;
beforeEach(() => {
  process.env = { ...config };
  // Keep Apple's client, JWT signing, request construction and response validation real.
  // Replace the two Apple trust/network boundaries with fictional evidence.
  decoded = jest.spyOn(SignedDataVerifier.prototype, 'verifyAndDecodeTransaction').mockImplementation(async function (jws) {
    if (this.environment !== apple.environment || !['from-phone', 'from-server'].includes(jws)) throw Error('bad receipt');
    return apple;
  });
  request = jest.spyOn(AppStoreServerAPIClient.prototype, 'makeFetchRequest').mockResolvedValue(ok);
});
afterEach(() => { process.env = original; jest.restoreAllMocks(); });

test.each([
  ['original .p8', pem],
  ['escaped lines', pem.trim().replace(/\n/g, '\\n')],
  ['quoted Windows lines', JSON.stringify(pem.replace(/\n/g, '\r\n'))],
  ['base64 of the file', Buffer.from(pem).toString('base64')],
  ['flattened PEM', pem.replace(/\n/g, ' ')],
])('TestFlight verifies Gold Monthly v2 with %s and the correct sandbox credentials', async (_, value) => {
  process.env.APPLE_IAP_SIGNING_KEY = value;
  expect(billingConfigurationIssues(process.env, 'apple')).not.toContain('APPLE_IAP_SIGNING_KEY');
  await expect(verifyApple('from-phone', user)).resolves.toMatchObject({
    tier: 'pro', environment: 'sandbox', status: 'active', paidVerified: false, productId: apple.productId,
  });
  expect(request).toHaveBeenCalledTimes(1);
  expect(request.mock.instances[0].urlBase).toBe('https://api.storekit-sandbox.apple.com');
  const [path, , method, , headers] = request.mock.calls[0];
  expect([method, path]).toEqual(['GET', '/inApps/v1/transactions/10001']);
  const [header, payload, signature] = headers.Authorization.slice(7).split('.');
  expect(verify('sha256', Buffer.from(header + '.' + payload),
    { key: keys.publicKey, dsaEncoding: 'ieee-p1363' }, Buffer.from(signature, 'base64url'))).toBe(true);
  expect(JSON.parse(Buffer.from(header, 'base64url'))).toMatchObject({ alg: 'ES256', kid: config.APPLE_IAP_KEY_ID });
  expect(JSON.parse(Buffer.from(payload, 'base64url'))).toMatchObject({
    iss: config.APPLE_IAP_ISSUER_ID, aud: 'appstoreconnect-v1', bid: apple.bundleId,
  });
  expect(decoded).toHaveBeenCalledWith('from-server');
});

test.each([
  ['invalid key', 'not a private key'],
  ['public key', keys.publicKey.export({ type: 'spki', format: 'pem' })],
  ['wrong curve', generateKeyPairSync('ec', { namedCurve: 'P-384' }).privateKey.export({ type: 'pkcs8', format: 'pem' })],
])('%s blocks Apple checkout before purchase and sends nothing to the store', async (_, key) => {
  process.env.APPLE_IAP_SIGNING_KEY = key;
  expect(billingConfigurationIssues(process.env, 'apple')).toContain('APPLE_IAP_SIGNING_KEY');
  expect(billingConfigurationIssues(process.env, 'google')).not.toContain('APPLE_IAP_SIGNING_KEY');
  await expect(verifyApple('from-phone', user)).rejects.toThrow('apple_signing_key_invalid');
  expect(request).not.toHaveBeenCalled();
});

test('only a verified server response can complete a transient Apple lookup', async () => {
  request.mockResolvedValueOnce({ ok: false, status: 500, json: async () => ({ errorCode: 5000001 }) });
  await expect(verifyApple('from-phone', user)).resolves.toMatchObject({ status: 'active', paidVerified: false });
  expect(request).toHaveBeenCalledTimes(2);
  expect(decoded).toHaveBeenCalledWith('from-server');
});

test('persistent Apple unavailability stops after one retry without verifying an invented response', async () => {
  request.mockResolvedValue({ ok: false, status: 503, json: async () => ({ errorMessage: 'private-token' }) });
  await expect(verifyApple('from-phone', user)).rejects.toThrow('apple_api_unavailable');
  expect(request).toHaveBeenCalledTimes(2);
  expect(decoded).not.toHaveBeenCalledWith('from-server');
});

test.each([[401, 'apple_api_auth'], [403, 'apple_api_auth'], [404, 'apple_api_not_found'], [429, 'apple_api_rate_limited']])(
  'App Store Server API %s never unlocks access and logs only a classified reason', async (status, reason) => {
    request.mockResolvedValue({ ok: false, status, json: async () => ({ errorCode: 123, errorMessage: 'private-token' }) });
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const res = { setHeader: jest.fn(), status: jest.fn().mockReturnThis(), json: jest.fn() };
    const lookup = verifyApple('from-phone', user);
    await expect(lookup).rejects.toThrow();
    await lookup.catch(error => security.failure(res, error));
    expect(request).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls).toEqual([['[movo-iap]', { code: reason }]]);
    expect(res.status).toHaveBeenCalledWith(503);
    expect(res.json).toHaveBeenCalledWith({ error: 'verification_unavailable' });
  }
);

test('the verify route releases a failed lease and commits the original TestFlight purchase only after recovery', async () => {
  const lease = { delete: jest.fn().mockReturnThis(), eq: jest.fn().mockReturnThis() };
  const db = {
    auth: { getUser: async () => ({ data: { user: { id: user } } }) },
    from: jest.fn(() => lease),
    rpc: jest.fn(async name => ({ data: {
      movo_iap_rate_limit: true, movo_iap_acquire: 'fixture-fence',
      movo_iap_commit: { tier: 'pro', status: 'active', expiresAt: new Date(apple.expiresDate).toISOString() },
    }[name] })),
  };
  jest.spyOn(security, 'adminClient').mockReturnValue(db);
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  const req = { method: 'POST', headers: { authorization: 'Bearer simulated' },
    body: { platform: 'apple', jwsRepresentation: 'from-phone' } };
  const res = { setHeader: jest.fn(), status: jest.fn().mockReturnThis(), json: jest.fn() };
  request.mockResolvedValueOnce({ ok: false, status: 401, json: async () => ({}) });
  await handler(req, res);
  expect(res.status).toHaveBeenLastCalledWith(503);
  expect(res.json).toHaveBeenLastCalledWith({ error: 'verification_unavailable' });
  expect(lease.delete).toHaveBeenCalledTimes(1);
  expect(db.rpc.mock.calls.map(([name]) => name)).toEqual(['movo_iap_rate_limit', 'movo_iap_acquire']);

  process.env.APPLE_IAP_SIGNING_KEY = JSON.stringify(pem);
  await handler(req, res);
  expect(request).toHaveBeenCalledTimes(2);
  expect(lease.delete).toHaveBeenCalledTimes(2);
  expect(db.rpc).toHaveBeenLastCalledWith('movo_iap_commit', expect.objectContaining({
    p_user_id: user, p_fence: 'fixture-fence',
    p_verified: expect.objectContaining({
      platform: 'apple', environment: 'sandbox', paidVerified: false, status: 'active',
      productId: apple.productId, storeSubscriptionKey: apple.originalTransactionId, tier: 'pro',
    }),
  }));
  expect(res.status).toHaveBeenLastCalledWith(200);
  expect(res.json).toHaveBeenLastCalledWith(expect.objectContaining({ verified: true, tier: 'pro', status: 'active' }));
});
