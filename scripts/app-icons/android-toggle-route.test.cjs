'use strict';
// Exercise the real owner route in isolation. Only its unavailable service
// boundaries are substituted; the route selection and body validation run as written.
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const caller=path.resolve(__dirname,'../../api/owner/index.js');
const code=fs.readFileSync(caller,'utf8');
function fixture(){
  const calls={clients:0,dispatch:0,buckets:0,auth:0};
  const mockModule={exports:{}};
  const requireMock=name=>{
    if(name==='@supabase/supabase-js')return {createClient:()=>{calls.clients++;return {auth:{getUser:async()=>{calls.auth++;return {error:'invalid'};}}};}};
    if(name==='../lib/android-toggle')return {dispatchToggle:async({token,openBucket})=>{
      calls.dispatch++;
      assert.equal(token,'fictional-token');
      if(calls.allow){await openBucket();return {code:202,versionCode:45};}
      return {code:403,error:'android_toggle_identity_denied'};
    }};
    if(name==='../lib/branding')return {privateBucket:async()=>{calls.buckets++;return {};},buildAuthorized:()=>false};
    return {};
  };
  vm.runInNewContext(code,{require:requireMock,module:mockModule,exports:mockModule.exports,
    process:{env:{SUPABASE_URL:'https://example.invalid',SUPABASE_ANON_KEY:'anon',SUPABASE_SERVICE_ROLE_KEY:'private',MOVO_OWNER_USER_IDS:'11111111-1111-4111-8111-111111111111'}},
    console},{filename:caller});
  const base={method:'POST',headers:{authorization:'Bearer fictional-token'},query:{view:'branding_ci_dispatch'},body:{}};
  const req=async overrides=>{
    const obj={status:0,data:null,headers:{}};
    const res={setHeader:(k,v)=>{obj.headers[k]=v;},status:c=>{obj.status=c;return res;},json:data=>{obj.data=data;return res;}};
    await mockModule.exports({...base,...overrides},res);return obj;
  };
  return {calls,req};
}
test('machine route never creates a privileged Supabase client for denied workflow identity',async()=>{
  const f=fixture(),response=await f.req({});
  assert.equal(response.status,403);
  assert.equal(f.calls.dispatch,1);
  assert.equal(f.calls.clients,0);
  assert.equal(f.calls.buckets,0);
  assert.equal(f.calls.auth,0);
});
test('machine route rejects GET, arbitrary owner actions, supplied codes and missing bearer before dispatch',async()=>{
  const f=fixture();
  for(const [overrides,status] of [[{method:'GET'},405],[{body:{versionCode:99}},400],[{body:{action:'grant'}},400],[{body:{sha:'a'.repeat(64)}},400],[{body:[]},400],[{headers:{}},401]]){
    assert.equal((await f.req(overrides)).status,status);
  }
  assert.equal(f.calls.dispatch,0);
  assert.equal(f.calls.clients,0);
});
test('only authorized machine path opens the private reservation bucket; ordinary owner auth cannot be bypassed',async()=>{
  const f=fixture();f.calls.allow=true;
  const response=await f.req({});assert.equal(response.status,202);assert.equal(response.data.versionCode,45);
  assert.equal(f.calls.buckets,1);assert.equal(f.calls.clients,1);
  assert.equal((await f.req({query:{view:'overview'}})).status,401);
  assert.equal(f.calls.dispatch,1);assert.equal(f.calls.auth,1);
});
