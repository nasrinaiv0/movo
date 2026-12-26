/** @jest-environment node */
'use strict';
const {permittedKey,reserveAI}=require('../../api/lib/aiBudget');

const actor='4e46cf3e-5d12-4ac4-83e5-0da7bceeecce';
const id='bc646ffc-7ab3-4107-97be-5b28b17fd980';
const constrained={limit:10,limit_reset:'monthly',limit_remaining:1,usage_monthly:9};
const env={SUPABASE_URL:'https://local.invalid',SUPABASE_SERVICE_ROLE_KEY:'test-service',OPENROUTER_API_KEY:'sk-or-'+'p'.repeat(29)};
test.each([null,{}, {limit:null},{limit:11},{limit_reset:'daily'},{limit_reset:'weekly'},{limit_remaining:0.044999},{limit_remaining:'5'},{usage_monthly:10},{usage_monthly:-1}])(
  'refuses unbounded or exhausted keys %j',change=>{
    const data=!change||!Object.keys(change).length?change:{...constrained,...change};
    expect(permittedKey(data,45000)).toBe(false);
  });
test('a bounded key may be stricter than the proposed cap',()=>{
  expect(permittedKey({...constrained,limit:5,usage_monthly:4},120000)).toBe(true);
  expect(permittedKey({...constrained,limit_reset:null},120000)).toBe(true);
});
test('reserves before spending, caches only the provider policy and accepts just one owner-matched charge',async()=>{
  const rpc=jest.fn().mockResolvedValue({data:id});
  const fetchImpl=jest.fn().mockResolvedValue({ok:true,json:async()=>({data:constrained})});
  const options={env,clientFactory:()=>({rpc}),fetchImpl};
  expect(await reserveAI(null,'chat',options)).toBeNull();
  expect(await reserveAI(actor,'tools',options)).toBeNull();
  expect(fetchImpl).not.toHaveBeenCalled();
  const settle=await reserveAI(actor,'receipt',options);
  expect(rpc).toHaveBeenCalledWith('movo_reserve_ai_request',{p_actor:actor,p_service:'receipt',p_extended:false});
  expect(fetchImpl).toHaveBeenCalledWith('https://openrouter.ai/api/v1/key',expect.objectContaining({method:'GET',redirect:'error'}));
  expect(JSON.stringify(fetchImpl.mock.calls)).not.toContain(actor);
  expect(await settle({cost:'0.01'})).toBe(false);
  expect(await settle({cost:-2})).toBe(false);
  expect(await settle()).toBe(false);
  rpc.mockResolvedValueOnce({data:true});
  expect(await settle({cost:0.0000122})).toBe(true);
  expect(rpc).toHaveBeenLastCalledWith('movo_record_ai_charge',{p_actor:actor,p_id:id,p_billed:13});
  expect(await settle({cost:0})).toBe(false);
  rpc.mockResolvedValueOnce({data:null});
  expect(await reserveAI(actor,'chat',options)).toBeNull();
  expect(fetchImpl).toHaveBeenCalledTimes(1);
});
test('a missing migration or wrong credential scope cannot authorize paid calls',async()=>{
  const options={env:{...env,OPENROUTER_API_KEY:'sk-or-'+'b'.repeat(19)},fetchImpl:jest.fn()
    .mockResolvedValueOnce({ok:false})
    .mockResolvedValueOnce({ok:true,json:async()=>({data:constrained})}),
    clientFactory:()=>({rpc:async()=>({error:{message:'private'}})})};
  expect(await reserveAI(actor,'chat',{...options,env:{...options.env,SUPABASE_SERVICE_ROLE_KEY:''}})).toBeNull();
  expect(options.fetchImpl).not.toHaveBeenCalled();
  expect(await reserveAI(actor,'chat',options)).toBeNull();
  expect(await reserveAI(actor,'chat',options)).toBeNull();
  expect(options.fetchImpl).toHaveBeenCalledTimes(2);
});
