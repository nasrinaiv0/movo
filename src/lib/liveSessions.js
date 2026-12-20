import {supabase} from './supabaseClient';
import {isNetworkFailure,withTimeout} from './networkFailure';

const HANDLE=/^[a-f0-9]{64}$/;
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const TYPES=new Set(['iphone','ipad','mac','android','windows','linux','other']);
const denied=()=>Object.assign(Error('session_not_verified'),{code:'MOVO_UNVERIFIED'});

export function isRevoked(cause){
  return cause?.code==='PT401' || cause?.code==='session_not_found' || cause?.code==='user_not_found'
    || cause?.code==='refresh_token_not_found' || cause?.code==='refresh_token_already_used'
    || cause?.message==='movo_session_revoked';
}

async function sessionRequest(owner,method,parameters,timeout=8500){
  if(!owner||!supabase)throw denied();
  const controller=new AbortController();
  try{
    const query=supabase.rpc(method,parameters);
    const {data,error,status}=await withTimeout(query.abortSignal?.(controller.signal)??query,timeout);
    if(error)throw Object.assign(Error('session_check_failed'),{
      code:isRevoked(error)?'PT401':error.code,status:status||error.status,
      retryable:isNetworkFailure(error)||status>=500||status===429
    });
    return data;
  }finally{controller.abort();}
}

export async function readPulse(owner){
  const pulse=await sessionRequest(owner,'movo_sync_pulse');
  if(pulse?.owner!==owner||!HANDLE.test(pulse.session)||(pulse.version!==null&&!UUID.test(pulse.version)))throw denied();
  return {owner,session:pulse.session,version:pulse.version};
}

export const samePulse=(a,b)=>!!(a&&b&&a.owner===b.owner&&a.session===b.session&&a.version===b.version);

export async function deviceList(owner){
  const result=await sessionRequest(owner,'movo_device_sessions');
  if(result?.owner!==owner||!Array.isArray(result.devices))throw denied();
  const seen=new Set();
  const devices=result.devices.map(device=>{
    if(!HANDLE.test(device?.id)||seen.has(device.id)||typeof device.current!=='boolean')throw denied();
    seen.add(device.id);
    const date=value=>typeof value==='string'&&Number.isFinite(Date.parse(value))?new Date(value).toISOString():null;
    return {id:device.id,current:device.current,type:TYPES.has(device.type)?device.type:'other',
      started:date(device.started),updated:date(device.updated)};
  });
  if(devices.filter(device=>device.current).length!==1)throw denied();
  return devices;
}

export async function removeDevice(owner,device){
  if(!HANDLE.test(device?.id)||device.current!==false)throw denied();
  const reply=await sessionRequest(owner,'movo_revoke_device',{p_device:device.id});
  if(reply?.owner!==owner||reply.removed!==true)throw denied();
}

// Missing rows can be a real removal on another device or a failed, truncated
// or incorrectly scoped read. Accept only provider-confirmed removals of
// unmodified rows. A pending local edit always goes through conflict review.
export async function confirmedRemovals(owner,missing){
  const batches=new Map();
  for(const row of missing){
    if(row.reason!=='remote_row_missing_without_tombstone'||
       !['financial_accounts','transactions'].includes(row.group)||!UUID.test(row.id))return false;
    if(!batches.has(row.group))batches.set(row.group,[]);
    batches.get(row.group).push(row.id);
  }
  for(const [group,ids] of batches){
    for(let i=0;i<ids.length;i+=500){
      if(await sessionRequest(owner,'movo_confirm_deletions',{p_group:group,p_ids:ids.slice(i,i+500)})!==true)return false;
    }
  }
  return true;
}

export function subscribeToOwnerChanges(owner,wake){
  if(!UUID.test(owner)||!supabase?.channel)return ()=>{};
  let channel;
  try{
    channel=supabase.channel('workspace-'+owner)
      .on('postgres_changes',{event:'*',schema:'public',table:'movo_workspace_changes',filter:'user_id=eq.'+owner},
        event=>{if(event.new?.user_id===owner)wake();});
    channel.subscribe();
  }catch{ /* The foreground check remains available without Realtime. */ }
  return ()=>{if(channel)Promise.resolve(supabase.removeChannel(channel)).catch(()=>{});};
}
