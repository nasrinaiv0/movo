import {confirmedRemovals,deviceList,isRevoked,readPulse,removeDevice,samePulse,subscribeToOwnerChanges} from './liveSessions';
import {monitorWorkspace} from './workspaceMonitor';
import {supabase} from './supabaseClient';

jest.mock('./supabaseClient',()=>({supabase:{rpc:jest.fn(),channel:jest.fn(),removeChannel:jest.fn()}}));
const owner='e1200000-0000-4000-8000-000000000001';
const first={type:'iphone',id:'a'.repeat(64),current:true};
const second={type:'android',id:'b'.repeat(64),current:false};
const pulse={owner,session:first.id,version:null};
const ok=data=>({data,error:null});
const settle=async(ms=0)=>{
  jest.advanceTimersByTime(ms);
  for(let i=0;i<6;i++)await Promise.resolve();
};
beforeEach(()=>{
  jest.useFakeTimers();
  Object.defineProperty(navigator,'onLine',{value:true,configurable:true});
  Object.defineProperty(document,'hidden',{value:false,configurable:true});
});
afterEach(()=>{
  jest.useRealTimers();
  delete navigator.onLine;
  delete document.hidden;
});
test('accepts only the checked owner and version and a non-credential session handle',async()=>{
  supabase.rpc.mockResolvedValueOnce(ok({...pulse,extra:'drop'}));
  expect(await readPulse(owner)).toEqual(pulse);
  expect(samePulse(pulse,{...pulse})).toBe(true);
  expect(samePulse(pulse,{...pulse,session:second.id})).toBe(false);
  for(const reply of [null,{...pulse,owner:'other'},{...pulse,version:'no'},{...pulse,session:'bad'}]){
    supabase.rpc.mockResolvedValueOnce(ok(reply));
    await expect(readPulse(owner)).rejects.toMatchObject({code:'MOVO_UNVERIFIED'});
  }
});
test('a delayed request is aborted and cannot change active state',async()=>{
  const abortSignal=jest.fn(()=>new Promise(()=>{}));
  supabase.rpc.mockReturnValue({abortSignal});
  const check=expect(readPulse(owner)).rejects.toMatchObject({code:'MOVO_TIMEOUT'});
  await settle(8500);await check;
  expect(abortSignal.mock.calls[0][0].aborted).toBe(true);
});
test('only definitive revocation is a sign out signal',async()=>{
  for(const error of [{code:'PT401'},{code:'session_not_found'},{message:'movo_session_revoked'}]){
    supabase.rpc.mockResolvedValueOnce({error});
    await expect(readPulse(owner)).rejects.toMatchObject({code:'PT401'});
    expect(isRevoked(error)).toBe(true);
  }
  for(const error of [{status:503},{status:401},{code:'PGRST202'},new Error('failed to fetch')]){
    expect(isRevoked(error)).toBe(false);
  }
});
test('session picker rejects mismatched, duplicate and ambiguous sessions',async()=>{
  for(const devices of [[second],[first,first],[first,{...second,current:true}],[first,{...second,id:'raw'}]]){
    supabase.rpc.mockResolvedValueOnce(ok({owner,devices}));
    await expect(deviceList(owner)).rejects.toThrow('session_not_verified');
  }
  supabase.rpc.mockResolvedValueOnce(ok({owner,devices:[{...first,user_agent:'private'},second]}));
  const devices=await deviceList(owner);
  expect(devices).toEqual([first,second].map(d=>({...d,started:null,updated:null})));
  supabase.rpc.mockClear();
  await expect(removeDevice(owner,first)).rejects.toThrow();
  expect(supabase.rpc).not.toHaveBeenCalled();
  supabase.rpc.mockResolvedValueOnce(ok({owner,removed:true}));
  await removeDevice(owner,second);
  expect(supabase.rpc).toHaveBeenCalledWith('movo_revoke_device',{p_device:second.id});
  supabase.rpc.mockResolvedValueOnce(ok({owner:'other',removed:true}));
  await expect(removeDevice(owner,second)).rejects.toThrow();
});
test('deletion proof is owner- and group-specific and all chunks must confirm',async()=>{
  const loss={id:owner,group:'transactions',reason:'remote_row_missing_without_tombstone'};
  expect(await confirmedRemovals(owner,[{...loss,reason:'edited'}])).toBe(false);
  expect(supabase.rpc).not.toHaveBeenCalled();
  supabase.rpc.mockResolvedValueOnce(ok(true)).mockResolvedValueOnce(ok(false));
  expect(await confirmedRemovals(owner,Array(501).fill(loss))).toBe(false);
  expect(supabase.rpc.mock.calls[0][1].p_ids).toHaveLength(500);
  expect(supabase.rpc.mock.calls[1][1]).toEqual({p_group:'transactions',p_ids:[owner]});
  supabase.rpc.mockResolvedValueOnce(ok(true));
  expect(await confirmedRemovals(owner,[loss])).toBe(true);
});
test('Realtime is a hint from the current owner only',()=>{
  const channel={on:jest.fn().mockReturnThis(),subscribe:jest.fn()};
  const wake=jest.fn();
  supabase.channel.mockReturnValue(channel);
  const close=subscribeToOwnerChanges(owner,wake);
  const [kind,filter,onChange]=channel.on.mock.calls[0];
  expect(kind).toBe('postgres_changes');
  expect(filter.filter).toBe('user_id=eq.'+owner);
  onChange({new:{user_id:'other'}});
  expect(wake).not.toHaveBeenCalled();
  onChange({new:{user_id:owner}});
  expect(wake).toHaveBeenCalledTimes(1);
  close();
  expect(supabase.removeChannel).toHaveBeenCalledWith(channel);
});
function start(overrides={}){
  const probe=jest.fn().mockResolvedValue(pulse);
  const onPulse=jest.fn(),onRevoked=jest.fn(),onFailure=jest.fn();
  const dispose=jest.fn(),subscribe=jest.fn(()=>dispose);
  const config={owner,current:()=>true,probe,onPulse,onRevoked,onFailure,subscribe,native:null,...overrides};
  return {...config,dispose,...monitorWorkspace(config)};
}
test('immediate check then every 5 seconds only while active, online and visible',async()=>{
  const check=start();
  await settle();expect(check.probe).toHaveBeenCalledTimes(1);
  await settle(4999);expect(check.probe).toHaveBeenCalledTimes(1);
  await settle(1);expect(check.probe).toHaveBeenCalledTimes(2);
  Object.defineProperty(document,'hidden',{value:true,configurable:true});
  document.dispatchEvent(new Event('visibilitychange'));
  await settle(100000);
  expect(check.probe).toHaveBeenCalledTimes(2);
  expect(check.dispose).toHaveBeenCalledTimes(1);
  Object.defineProperty(document,'hidden',{value:false,configurable:true});
  document.dispatchEvent(new Event('visibilitychange'));
  await settle();expect(check.probe).toHaveBeenCalledTimes(3);
  Object.defineProperty(navigator,'onLine',{value:false,configurable:true});
  window.dispatchEvent(new Event('offline'));await settle(60000);
  expect(check.probe).toHaveBeenCalledTimes(3);
  Object.defineProperty(navigator,'onLine',{value:true,configurable:true});
  window.dispatchEvent(new Event('online'));window.dispatchEvent(new Event('focus'));
  await settle();expect(check.probe).toHaveBeenCalledTimes(4);
  check.stop();await settle(60000);expect(check.probe).toHaveBeenCalledTimes(4);
});
test('native background pauses the timer, foreground revalidates and late listener is removed',async()=>{
  const remove=jest.fn(),native={addListener:jest.fn().mockResolvedValue({remove})};
  const check=start({native});await settle();
  const change=native.addListener.mock.calls[0][1];
  change({isActive:false});await settle(40000);expect(check.probe).toHaveBeenCalledTimes(1);
  change({isActive:true});await settle();expect(check.probe).toHaveBeenCalledTimes(2);
  check.stop();expect(remove).toHaveBeenCalledTimes(1);
  const next=start({native});next.stop();await settle();expect(remove).toHaveBeenCalledTimes(2);
});
test('coalesces concurrent mutations and ignores superseded responses',async()=>{
  let resolve;
  const probe=jest.fn(()=>new Promise(r=>{resolve=r;}));
  let current=true;
  const check=start({probe,current:()=>current});await settle();
  check.wake();check.wake();check.wake();await settle(60000);
  expect(probe).toHaveBeenCalledTimes(1);
  resolve(pulse);await settle();await settle(1);
  expect(probe).toHaveBeenCalledTimes(2);
  current=false;resolve(pulse);await settle();
  expect(check.onPulse).toHaveBeenCalledTimes(1);
  check.stop();
});
test('backoff is bounded, successful recovery restores five seconds, revocation stops all work',async()=>{
  const probe=jest.fn().mockRejectedValue(new TypeError('network'));
  const check=start({probe});
  await settle();
  for(const delay of [5000,10000,20000,40000,60000]){
    const calls=probe.mock.calls.length;
    await settle(delay-1);
    expect(probe).toHaveBeenCalledTimes(calls);
    await settle(1);expect(probe).toHaveBeenCalledTimes(calls+1);
  }
  probe.mockResolvedValueOnce(pulse).mockRejectedValueOnce({code:'PT401'});
  await settle(60000);expect(check.onPulse).toHaveBeenCalledTimes(1);
  await settle(5000);expect(check.onRevoked).toHaveBeenCalledTimes(1);
  const calls=probe.mock.calls.length;
  window.dispatchEvent(new Event('online'));await settle(60000);
  expect(probe).toHaveBeenCalledTimes(calls);
});
