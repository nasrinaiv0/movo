import {observeCloudChanges,observeSupabaseFetch} from './cloudEvents';

const base='https://example.test';
const url=base+'/rest/v1/';
const request=async()=>({status:200,ok:true});
const run=observeSupabaseFetch(base+'/',request);
test('a successful table or finance RPC mutation wakes the current lease without sharing data',async()=>{
  const wake=jest.fn(),stop=observeCloudChanges(wake);
  for(const [path,method] of [['transactions?select=id','POST'],['financial_accounts','PATCH'],['user_preferences','DELETE'],['rpc/record_loan_event','POST']]){
    expect((await run(url+path,{method})).ok).toBe(true);
  }
  expect(wake.mock.calls).toEqual([[],[],[],[]]);
  stop();
});
test('ordinary checks, other origins, denied writes and setup reads never trigger additional sync loops',async()=>{
  const wake=jest.fn(),stop=observeCloudChanges(wake);
  await run(url+'transactions');
  for(const path of ['rpc/movo_sync_pulse','rpc/movo_device_sessions','rpc/ensure_bill_occurrences','rpc/movo_confirm_deletions']){
    await run(url+path,{method:'POST'});
  }
  await run('https://example.test.other/rest/v1/transactions',{method:'PATCH'});
  await observeSupabaseFetch(base,async()=>({status:409,ok:false}))(url+'transactions',{method:'POST'});
  expect(wake).not.toHaveBeenCalled();
  const denied=observeSupabaseFetch(base,async()=>({status:401,ok:false}));
  await denied(url+'rpc/movo_sync_pulse');
  await denied(url+'transactions');
  expect(wake).toHaveBeenCalledTimes(1);
  stop();
});
test('a late response cannot wake another account or resurrect a prior lease',async()=>{
  const a=jest.fn(),b=jest.fn(),close=observeCloudChanges(a);
  const pending=run(url+'transactions',{method:'POST'});
  const stop=observeCloudChanges(b);close();
  await pending;
  expect(a).not.toHaveBeenCalled();expect(b).not.toHaveBeenCalled();
  await run({url:url+'budgets',method:'DELETE'});
  expect(b).toHaveBeenCalledTimes(1);
  stop();
});
