/* Server routes for referral codes, the free month and download links (api/). */
jest.mock('@supabase/supabase-js', () => ({ createClient: jest.fn() }));
const { createClient } = require('@supabase/supabase-js');
const claim = require('../../api/referrals/claim');
const status = require('../../api/referrals/status');
const challenge = require('../../api/referrals/challenge');
const redeem = require('../../api/referrals/redeem');
const reward = require('../../api/referrals/reward-code');
const { createHash } = require('node:crypto');
const trial = require('../../api/purchases/trial');
const download = require('../../api/download');
const { normalizeReferralCode, normalizeTrialCode } = require('../../api/lib/referralCode');

const USER = '11111111-1111-4111-8111-111111111111';
const res = () => {
  const r = { headers: {}, statusCode: 200 };
  r.setHeader = jest.fn((k, v) => { r.headers[k] = v; });
  r.status = jest.fn(code => { r.statusCode = code; return r; });
  r.json = jest.fn(body => { r.body = body; return r; });
  r.end = jest.fn(() => r);
  return r;
};
let rpc;
beforeEach(() => {
  process.env.SUPABASE_URL = 'https://example.supabase.co';
  process.env.SUPABASE_ANON_KEY = 'public-test-key';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'private-test-key';
  delete process.env.MOVO_REFERRAL_POINTS_ENABLED;
  delete process.env.MOVO_REWARD_CODES_ENABLED;
  delete process.env.MOVO_IOS_APP_STORE_URL;
  delete process.env.MOVO_ANDROID_STORE_URL;
  delete process.env.APPLE_APP_ID;
  rpc = jest.fn().mockResolvedValue({ data: { claimed: true }, error: null });
  createClient.mockImplementation(() => ({
    auth: { getUser: jest.fn().mockResolvedValue({ data: { user: { id: USER } }, error: null }) },
    rpc,
  }));
});
afterAll(() => {
  ['SUPABASE_URL', 'SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY', 'MOVO_REFERRAL_POINTS_ENABLED', 'MOVO_REWARD_CODES_ENABLED', 'MOVO_IOS_APP_STORE_URL', 'MOVO_ANDROID_STORE_URL', 'APPLE_APP_ID'].forEach(k => delete process.env[k]);
});
const post = (body, auth = 'Bearer signed-in') => ({ method: 'POST', headers: { authorization: auth, 'x-movo-referral-rewards': '2' }, body });

test('server and app agree on the code format', () => {
  expect(normalizeReferralCode(' m78038 ')).toBe('M78038');
  expect(normalizeReferralCode('MO7803')).toBeNull();
  expect(normalizeTrialCode(undefined)).toBe('');
  expect(normalizeTrialCode('M78038')).toBe('M78038');
  expect(normalizeTrialCode('abcdefabcdefabcdefabcdef')).toBe('abcdefabcdefabcdefabcdef');
  expect(normalizeTrialCode('nope')).toBeNull();
  expect(normalizeTrialCode(5)).toBeNull();
});

test('claim: needs a valid code and a signed-in account, and passes only the verified user id', async () => {
  let r = res(); await claim(post({ code: 'not-a-code' }), r);
  expect(r.statusCode).toBe(400);
  expect(rpc).not.toHaveBeenCalled();
  r = res(); await claim(post({ code: 'M78038' }, ''), r);
  expect(r.statusCode).toBe(401);
  r = res(); await claim(post({ code: 'm78038', userId: 'someone-else' }), r);
  expect(r.statusCode).toBe(200);
  expect(r.body).toEqual({ claimed: true });
  expect(rpc).toHaveBeenCalledWith('movo_claim_referral_code', { p_user_id: USER, p_code: 'M78038' });
  expect(r.headers['Cache-Control']).toBe('private, no-store');
});

test('claim: database reasons map to statuses, unknown reasons are not echoed', async () => {
  rpc.mockResolvedValueOnce({ data: { claimed: false, error: 'too_many_attempts' }, error: null });
  let r = res(); await claim(post({ code: 'M78038' }), r);
  expect(r.statusCode).toBe(429);
  expect(r.body).toEqual({ error: 'too_many_attempts' });
  rpc.mockResolvedValueOnce({ data: { claimed: false, error: 'already_referred' }, error: null });
  r = res(); await claim(post({ code: 'M78038' }), r);
  expect(r.statusCode).toBe(409);
  rpc.mockResolvedValueOnce({ data: { claimed: false, error: '<internal detail>' }, error: null });
  r = res(); await claim(post({ code: 'M78038' }), r);
  expect(r.body).toEqual({ error: 'referral_not_eligible' });
  rpc.mockResolvedValueOnce({ data: null, error: { message: 'function does not exist' } });
  r = res(); await claim(post({ code: 'M78038' }), r);
  expect(r.statusCode).toBe(503);
  r = res(); await claim({ method: 'GET', headers: {} }, r);
  expect(r.statusCode).toBe(405);
});

test('status reports whether points are switched on; native proof routes stay closed until then', async () => {
  rpc.mockResolvedValueOnce({ data: { referralCode: 'M78038', points: 0, canClaim: true }, error: null });
  let r = res(); await status({ method: 'GET', headers: { authorization: 'Bearer x', 'x-movo-referral-rewards': '2' } }, r);
  expect(r.body).toEqual({ referralCode: 'M78038', points: 0, canClaim: true, pointsEnabled: false });
  r = res(); await challenge(post({}), r);
  expect(r.statusCode).toBe(503);
  expect(r.body).toEqual({ error: 'referrals_not_configured' });
  process.env.MOVO_REFERRAL_POINTS_ENABLED = 'true';
  rpc.mockResolvedValueOnce({ data: { points: 5 }, error: null });
  r = res(); await status({ method: 'GET', headers: { authorization: 'Bearer x', 'x-movo-referral-rewards': '2' } }, r);
  expect(r.body.pointsEnabled).toBe(true);
  r = res(); await status({ method: 'GET', headers: { authorization: 'Bearer x' } }, r);
  expect(r.body.pointsEnabled).toBe(false);
});

test('free month: short and older codes are sent, wrong ones refused, returned errors are reported', async () => {
  rpc.mockResolvedValue({ data: { tier: 'pro', source: 'trial' }, error: null });
  let r = res(); await trial(post({ referralCode: ' m78038 ' }), r);
  expect(rpc).toHaveBeenLastCalledWith('claim_movo_trial', { p_referral_code: 'M78038' });
  expect(r.statusCode).toBe(200);
  r = res(); await trial(post({}), r);
  expect(rpc).toHaveBeenLastCalledWith('claim_movo_trial', { p_referral_code: null });
  r = res(); await trial(post({ referralCode: 'ABCDEFABCDEFABCDEFABCDEF' }), r);
  expect(rpc).toHaveBeenLastCalledWith('claim_movo_trial', { p_referral_code: 'abcdefabcdefabcdefabcdef' });
  rpc.mockClear();
  r = res(); await trial(post({ referralCode: 'a'.repeat(64) }), r);
  expect(r.statusCode).toBe(400);
  expect(rpc).not.toHaveBeenCalled();
  rpc.mockResolvedValueOnce({ data: { error: 'invalid_referral_code' }, error: null });
  r = res(); await trial(post({ referralCode: 'M00001' }), r);
  expect(r.statusCode).toBe(400);
  expect(r.body).toEqual({ error: 'invalid_referral_code' });
  rpc.mockResolvedValueOnce({ data: { error: 'too_many_attempts' }, error: null });
  r = res(); await trial(post({ referralCode: 'M00001' }), r);
  expect(r.statusCode).toBe(429);
});

const PLAY = 'https://play.google.com/store/apps/details?id=com.nasrinai.movo';
const playRef = code => `${PLAY}&referrer=${encodeURIComponent(`utm_source=movo_referral&utm_medium=qr&movo_ref=${code}`)}`;

test('download (Android): always Google Play, with the friend’s code in the install referrer', () => {
  let r = res(); download({ method: 'GET', query: { platform: 'android', ref: 'm78038' } }, r);
  expect(r.statusCode).toBe(302);
  expect(r.headers.Location).toBe(playRef('M78038'));
  expect(new URL(r.headers.Location).searchParams.get('id')).toBe('com.nasrinai.movo');
  expect(new URLSearchParams(new URL(r.headers.Location).searchParams.get('referrer')).get('movo_ref')).toBe('M78038');
  r = res(); download({ method: 'GET', query: { platform: 'android' } }, r);
  expect(r.headers.Location).toBe(PLAY);
  // Each person's code gives a different link.
  r = res(); download({ method: 'GET', query: { platform: 'android', ref: 'M12345' } }, r);
  expect(r.headers.Location).toBe(playRef('M12345'));
});

test('download (iPhone): the App Store from APPLE_APP_ID, with a page that shows and copies the code', () => {
  process.env.APPLE_APP_ID = '6754321098';
  let r = res(); download({ method: 'GET', query: { platform: 'ios' } }, r);
  expect(r.statusCode).toBe(302);
  expect(r.headers.Location).toBe('https://apps.apple.com/app/id6754321098');
  r = res(); download({ method: 'GET', query: { platform: 'ios', ref: 'm78038' } }, r);
  expect(r.statusCode).toBe(200);
  expect(r.headers['Content-Type']).toBe('text/html; charset=utf-8');
  const html = r.end.mock.calls[0][0];
  expect(html).toContain('data-ref="M78038"');
  expect(html).toContain('<link rel="stylesheet" href="/scrollbars.css">');
  expect(html).toContain('href="https://apps.apple.com/app/id6754321098"');
  expect(html).toContain('<script src="/get-movo.js" defer></script>');
  expect(html).not.toMatch(/<script>(?!<\/script>)/); // no inline script (the site CSP blocks it)
  // A configured App Store address wins.
  process.env.MOVO_IOS_APP_STORE_URL = 'https://apps.apple.com/ph/app/movo/id1234567890';
  r = res(); download({ method: 'GET', query: { platform: 'ios' } }, r);
  expect(r.headers.Location).toBe('https://apps.apple.com/ph/app/movo/id1234567890');
  r = res(); download({ method: 'HEAD', query: { platform: 'ios', ref: 'M78038' } }, r);
  expect(r.end).toHaveBeenCalledWith('');
});

test('download (iPhone): APPLE_APP_ID is read the way the billing settings are written', () => {
  for (const value of [' 6754321098 ', '"6754321098"', 'id6754321098']) {
    process.env.APPLE_APP_ID = value;
    const r = res(); download({ method: 'GET', query: { platform: 'ios' } }, r);
    expect(r.headers.Location).toBe('https://apps.apple.com/app/id6754321098');
  }
  for (const value of ['', '0', '42', 'com.nasrinai.movo', '6754321098x', '1e12']) {
    process.env.APPLE_APP_ID = value;
    const r = res(); download({ method: 'GET', query: { platform: 'ios', ref: 'M78038' } }, r);
    expect(r.headers.Location).toBe('/?download=ios&ref=M78038');
  }
});

test('download (iPhone): until the App Store id is known, the web app keeps the code', () => {
  delete process.env.APPLE_APP_ID;
  const r = res(); download({ method: 'GET', query: { platform: 'ios', ref: 'm78038' } }, r);
  expect(r.statusCode).toBe(302);
  expect(r.headers.Location).toBe('/?download=ios&ref=M78038');
});

test('download: never redirects to an unexpected address and ignores bad input', () => {
  process.env.MOVO_IOS_APP_STORE_URL = 'https://evil.example/app/id1234567890';
  process.env.MOVO_ANDROID_STORE_URL = 'https://play.google.com/store/apps/details?id=com.someone.else';
  process.env.APPLE_APP_ID = '12345"><script>';
  let r = res(); download({ method: 'GET', query: { platform: 'ios', ref: '"><script>' } }, r);
  expect(r.headers.Location).toBe('/?download=ios');
  r = res(); download({ method: 'GET', query: { platform: 'android', ref: 'M78038' } }, r);
  expect(r.headers.Location).toBe(playRef('M78038'));
  r = res(); download({ method: 'GET', query: { platform: 'android', ref: '"><script>' } }, r);
  expect(r.headers.Location).toBe(PLAY);
  r = res(); download({ method: 'GET', query: { platform: 'https://evil.example', ref: 'M78038' } }, r);
  expect(r.headers.Location).toBe('/?ref=M78038');
  r = res(); download({ method: 'GET', query: { platform: '__proto__' } }, r);
  expect(r.headers.Location).toBe('/');
  r = res(); download({ method: 'POST', query: {} }, r);
  expect(r.statusCode).toBe(405);
});

test('redeem: closed until points are on and validates the tier and request id', async () => {
  const requestId = 'd8cdd087-7d5d-4a20-bad7-b5db04acb2cf';
  const body = { months: 1, tier: 'pro_plus', requestId };
  let r = res(); await redeem(post(body), r);
  expect(r.statusCode).toBe(503);
  process.env.MOVO_REFERRAL_POINTS_ENABLED = 'true';
  for (const extra of [{ months: 0 }, { months: 13 }, { months: 1.5 }, { months: '1' }, { tier: 'free' }, { requestId: 'forged' }]) {
    r = res(); await redeem(post({ ...body, ...extra }), r);
    expect(r.statusCode).toBe(400);
  }
  r = res(); await redeem({ ...post(body), headers: { authorization: 'Bearer signed-in' } }, r);
  expect(r.statusCode).toBe(409);
  expect(rpc).not.toHaveBeenCalled();
  const result = { redeemedMonths: 1, tier: 'pro_plus', points: 40 };
  rpc.mockResolvedValueOnce({ data: result, error: null });
  r = res(); await redeem(post({ ...body, userId: 'someone-else', points: 99999 }), r);
  expect(rpc).toHaveBeenCalledWith('movo_redeem_referral_points', { p_user_id: USER, p_months: 1, p_tier: 'pro_plus', p_request_id: requestId });
  expect(r.body).toEqual(result);
  for (const reason of ['not_enough_points', 'store_plan_active', 'redemption_request_conflict']) {
    rpc.mockResolvedValueOnce({ data: null, error: { message: reason } });
    r = res(); await redeem(post(body), r);
    expect(r.statusCode).toBe(409);
    expect(r.body).toEqual({ error: reason });
  }
  rpc.mockResolvedValueOnce({ data: null, error: { message: 'connection reset' } });
  r = res(); await redeem(post(body), r);
  expect(r.statusCode).toBe(503);
  expect(r.body).toEqual({ error: 'redeem_unavailable' });
});

test('reward codes require both switches and a verified session, then send only the hash and authenticated owner', async () => {
  const code = 'MOVO-ABCD2345EFGH6723';
  process.env.MOVO_REWARD_CODES_ENABLED = 'true';
  let r = res();
  await reward(post({ code }), r);
  expect(r.statusCode).toBe(503);

  process.env.MOVO_REFERRAL_POINTS_ENABLED = 'true';
  r = res();
  await reward(post({ code }, ''), r);
  expect(r.statusCode).toBe(401);
  r = res();
  await reward(post({ code }), r);
  expect(r.statusCode).toBe(403);
  expect(rpc).not.toHaveBeenCalled();

  createClient.mockImplementation(() => ({
    auth: { getUser: jest.fn().mockResolvedValue({ data: { user: { id: USER, email_confirmed_at: '2026-01-01' } } }) },
    rpc,
  }));
  rpc.mockResolvedValueOnce({ data: true, error: null });
  rpc.mockResolvedValueOnce({ data: { alreadyClaimed: false, pointsAdded: 50, points: 85, internal: 'hidden' } });
  r = res();
  await reward(post({ code: ' ' + code.toLowerCase() + ' ', userId: 'another', points: 750 }), r);
  expect(r.statusCode).toBe(200);
  expect(r.body).toEqual({ alreadyClaimed: false, pointsAdded: 50, points: 85 });
  expect(rpc).toHaveBeenCalledWith('movo_claim_reward_code', {
    p_user_id: USER, p_code_hash: createHash('sha256').update(code).digest('hex'),
  });
  expect(r.headers['Cache-Control']).toBe('private, no-store');
});

test('developer referral code cannot use legacy schema or claim a second code',async()=>{
 process.env.MOVO_REFERRAL_POINTS_ENABLED='true';process.env.MOVO_REWARD_CODES_ENABLED='true';
 createClient.mockImplementation(()=>({auth:{getUser:jest.fn().mockResolvedValue({data:{user:{id:USER,email_confirmed_at:'2026-01-01'}}})},rpc}));
 const code='MOVO-ABCD2345EFGH6723';
 rpc.mockResolvedValueOnce({data:null,error:{message:'missing migration'}});
 let r=res();await reward(post({code}),r);expect(r.statusCode).toBe(503);
 expect(rpc).not.toHaveBeenCalledWith('movo_claim_reward_code',expect.anything());
 rpc.mockResolvedValueOnce({data:true,error:null});rpc.mockResolvedValueOnce({data:{error:'referral_code_already_used'},error:null});
 r=res();await reward(post({code}),r);expect(r.statusCode).toBe(409);expect(r.body).toEqual({error:'referral_code_already_used'});
});
