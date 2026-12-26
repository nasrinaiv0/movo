const mockVault = new Map();
const mockAuth = { verifyOtp:jest.fn(), refreshSession:jest.fn(), getUser:jest.fn(), signInWithOtp:jest.fn(),
  admin:{ signOut:jest.fn() } };
const mockRead = jest.fn();
const mockIsolate = jest.fn();
const mockUnlock = jest.fn();
jest.mock('../../lib/native', () => ({
  MovoNative: {
    secureGet: async ({key})=>({value:mockVault.get(key)??null}),
    secureSet: async ({key,value})=>{mockVault.set(key,value);},
    secureRemove: async ({key})=>{mockVault.delete(key);},
  },
  nativeAuthenticate: (...args)=>mockUnlock(...args),
}));
jest.mock('../../lib/platform', () => ({isNativeApp:()=>true,apiUrl:path=>path}));
jest.mock('../../lib/nativeAutomationKey', () => ({isolateAutomation:(...args)=>mockIsolate(...args)}));
jest.mock('../../lib/supabaseClient', () => ({supabase:{auth:{getSession:()=>mockRead()}}}));
jest.mock('@supabase/supabase-js', () => ({createClient:jest.fn(()=>({auth:mockAuth}))}));
jest.mock('@capacitor/preferences', () => ({Preferences:{get:async ()=>({value:null})}}));
const { createClient } = require('@supabase/supabase-js');
const { nativeSecureAuthStorage } = require('../../lib/nativeSecureAuthStorage');
const { activeSession, directory, encode } = require('./record');
const { enroll, sendLoginCode, listProfiles, switchProfile, biometric, removeProfile, forgetOthers } = require('./sessions');
const key='sb-test-auth-token';
const original=process.env.REACT_APP_SUPABASE_URL;
const random=crypto.randomUUID;
const fetchBefore=global.fetch;
const session=n=>({user:{id:'00000000-0000-4000-8000-00000000000'+n,email:'example'+n+'@example.invalid'},
  access_token:'synthetic_access_'+n,refresh_token:'synthetic_refresh_'+n,expires_at:Math.floor(Date.now()/1000)+3600});
const [a,b,c] = [1,2,3].map(session);
const owner = a.user.id;
const base={owner,alive:()=>true,code:'123456',email:'example2@example.invalid',beforeSwitch:jest.fn(),reload:jest.fn()};
const get=()=>directory(mockVault.get(key));
const fill=async()=>{
  mockAuth.verifyOtp.mockResolvedValueOnce({data:{session:b}}).mockResolvedValueOnce({data:{session:c}});
  await enroll(base);
  await enroll({...base,email:'example3@example.invalid'});
};
beforeEach(()=>{
  jest.clearAllMocks();
  createClient.mockImplementation(()=>({auth:mockAuth}));
  mockVault.clear();
  mockVault.set(key,JSON.stringify(a));
  mockAuth.admin.signOut.mockResolvedValue({});
  mockAuth.signInWithOtp.mockResolvedValue({});
  mockUnlock.mockResolvedValue(true);
  mockRead.mockImplementation(async()=>({data:{session:JSON.parse(activeSession(mockVault.get(key)))}}));
  process.env.REACT_APP_SUPABASE_URL='https://test.supabase.co';
  crypto.randomUUID=()=> 'fixture';
  Object.defineProperty(navigator,'onLine',{configurable:true,value:true});
  global.fetch=jest.fn(async (url,options)=>{
    expect(url).toBe('/api/purchases/profiles');
    expect(options.redirect).toBe('error');
    expect(options.body).not.toContain('synthetic_refresh');
    expect(options.body).not.toContain('example.invalid');
    const members = JSON.parse(options.body).members;
    return {ok:true,json:async()=>({users:[owner,...members.map(m=>m===b.access_token?b.user.id:c.user.id)],until:Date.now()+120000})};
  });
});
afterAll(()=>{
  global.fetch=fetchBefore; crypto.randomUUID=random;
  if(original===undefined) delete process.env.REACT_APP_SUPABASE_URL; else process.env.REACT_APP_SUPABASE_URL=original;
  delete navigator.onLine;
});
test('enrollment uses existing accounts only and no persistent secondary auth clients',async()=>{
  await sendLoginCode(base.email);
  expect(mockAuth.signInWithOtp).toHaveBeenCalledWith({email:base.email,options:{shouldCreateUser:false}});
  await fill();
  for(const [, ,config] of createClient.mock.calls) expect(config.auth).toMatchObject({
    persistSession:false,autoRefreshToken:false,detectSessionInUrl:false,
  });
  const redacted = await listProfiles(owner);
  expect(redacted.slots).toHaveLength(3);
  expect(JSON.stringify(redacted)).not.toContain('synthetic_');
  expect(JSON.stringify(redacted)).not.toContain('example2@');
  expect(mockIsolate).toHaveBeenCalledWith(owner);
  expect(JSON.parse(await nativeSecureAuthStorage.getItem(key))).toEqual(a);
  expect(JSON.stringify(localStorage)).not.toContain('synthetic_');
  const removed=await removeProfile({...base,id:b.user.id});
  expect(removed.profiles.slots).toHaveLength(2);
  expect(mockAuth.admin.signOut).toHaveBeenCalledWith(b.access_token,'local');
  expect(await forgetOthers(base)).toBe(true);
  expect(mockVault.get(key)).toEqual(JSON.stringify(a));
});
test('subscription revoked during switching invalidates the offline grant and keeps the current login',async()=>{
  await fill();
  global.fetch.mockResolvedValueOnce({ok:false,status:403});
  await expect(switchProfile({...base,id:b.user.id})).rejects.toThrow('platinum_required');
  expect(get().until).toBe(0);
  Object.defineProperty(navigator,'onLine',{value:false,configurable:true});
  await expect(switchProfile({...base,id:b.user.id})).rejects.toThrow('offline_expired');
  expect(get().active).toBe(owner);
  expect(base.reload).not.toHaveBeenCalled();
});
test('biometrics and explicit approval are needed, and stale authorization cannot overwrite a refreshed session',async()=>{
  await fill();
  await biometric(base);
  const d=get();
  d.slots[1].biometric=true; mockVault.set(key,encode(d));
  mockUnlock.mockResolvedValue(false);
  await expect(switchProfile({...base,id:b.user.id})).rejects.toThrow('authentication_required');
  await expect(switchProfile({...base,id:c.user.id,beforeSwitch:()=>nativeSecureAuthStorage.setItem(key,
    JSON.stringify({...a,access_token:'rotated'}))})).rejects.toThrow('account_changed');
  expect(JSON.parse(await nativeSecureAuthStorage.getItem(key)).access_token).toBe('rotated');
});
test('fresh signed-in identities stay isolated through an offline handoff and reload',async()=>{
  await fill();
  Object.defineProperty(navigator,'onLine',{value:false,configurable:true});
  await switchProfile({...base,id:c.user.id});
  expect(base.beforeSwitch).toHaveBeenCalledTimes(1);
  expect(base.reload).toHaveBeenCalledTimes(1);
  expect(JSON.parse(activeSession(mockVault.get(key)))).toEqual(c);
  expect(get().slots[0].session).toEqual(a);
  await expect(nativeSecureAuthStorage.getItem(key)).rejects.toThrow('account_changed');
});
