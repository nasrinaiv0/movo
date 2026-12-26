const mockLive = jest.fn();
jest.mock('../../../api/_lib/sessionProbe', () => (...args) => mockLive(...args));
const mockCheck = jest.fn();
const mockGrant = jest.fn();
jest.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    auth:{ getUser:mockCheck },
    rpc:async () => ({data:{active:true}}),
    from: () => ({ select: () => ({ eq: () => ({ eq: async () => ({data:[]}) }) }) }),
  }),
}));
jest.mock('../../../api/lib/platinum', () => ({platinumAccess: (...args)=>mockGrant(...args)}));
const handler = require('../../../api/purchases/profiles');
const a = 'A'.repeat(25), b = 'B'.repeat(25), c = 'C'.repeat(25);
const env = process.env;
beforeEach(()=>{
  process.env = {...env,SUPABASE_URL:'https://example.invalid',SUPABASE_ANON_KEY:'fixture',SUPABASE_SERVICE_ROLE_KEY:'fixture'};
  mockCheck.mockReset().mockImplementation(async s=>({data:{user:{id:s[0]}}}));
  mockLive.mockReset().mockImplementation(async (client,token,owner)=>({owner,session:'a'.repeat(64)}));
  mockGrant.mockReset().mockReturnValue({expiresAt:new Date(Date.now()+86400000).toISOString()});
});
afterEach(()=>{process.env=env;});
async function check(members, more={}) {
  const res={setHeader:jest.fn(),status(code){this.code=code;return this;},json(body){this.body=body;}};
  await handler({method:'POST',headers:{authorization:'Bearer '+a,'content-type':'application/json'},body:{members,...more}},res);
  expect(res.setHeader).toHaveBeenCalledWith('Cache-Control','private, no-store');
  expect(JSON.stringify(res.body)).not.toContain(a);
  return res;
}
test('a sponsor and two different Auth identities receive a short device-only grant', async()=>{
  const before = Date.now();
  const res = await check([b,c]);
  expect(res.code).toBe(200);
  expect(res.body.users).toEqual(['A','B','C']);
  expect(res.body.until).toBeGreaterThan(before);
  expect(res.body.until).toBeLessThanOrEqual(Date.now()+900000);
  expect(mockCheck).toHaveBeenCalledTimes(3);
});
test('other sessions are never read before checking the sponsor', async()=>{
  mockGrant.mockReturnValue(null);
  expect((await check([b])).code).toBe(403);
  expect(mockCheck).toHaveBeenCalledTimes(1);
});
test('duplicate owners, expired sessions and unauthenticated submissions fail closed', async()=>{
  expect((await check([b,c,'Z'.repeat(25)])).code).toBe(400);
  expect((await check([b],{owner:'A'})).code).toBe(400);
  expect((await check([a])).code).toBe(400);
  expect((await check([b,b+'1'])).code).toBe(401);
  mockCheck.mockResolvedValue({error:true});
  expect((await check([c])).code).toBe(401);
  mockCheck.mockRejectedValue(new Error(b));
  const problem = await check([c]);
  expect(problem.code).toBe(503);
  expect(JSON.stringify(problem.body)).not.toContain(b);
});
test('a signed-out session cannot sponsor or join a group while its token is still unexpired', async()=>{
  mockLive.mockImplementation(async (client,token,owner)=>token===c?null:{owner,session:'a'.repeat(64)});
  expect((await check([b,c])).code).toBe(401);
  mockLive.mockResolvedValue(null);
  expect((await check([b])).code).toBe(401);
  expect(mockGrant).toHaveBeenCalledTimes(1);
});
