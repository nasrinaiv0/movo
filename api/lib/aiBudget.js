'use strict';

const { createHash } = require('node:crypto');
const { createClient } = require('@supabase/supabase-js');
const { getPlan } = require('./planAccess');
const { platinumAccess, approvedEdition } = require('./platinum');
const products = require('../_lib/store-products');

const holds=Object.freeze({chat:45000,receipt:120000,transcription:25000});
const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
let cached;
// A quote is a routing precaution. Only the provider can enforce a key's
// actual ceiling, including requests from other deployments and billing lag.
function permittedKey(data,hold) {
  return Number.isFinite(data?.limit) && data.limit>0 && data.limit<=10
    && (data.limit_reset==='monthly'||data.limit_reset===null)
    && Number.isFinite(data.limit_remaining) && data.limit_remaining<=data.limit
    && Math.floor(data.limit_remaining*1e6)>=hold
    && (data.usage_monthly===undefined || (Number.isFinite(data.usage_monthly)
      && data.usage_monthly>=0 && Math.ceil(data.usage_monthly*1e6)+hold<=10000000));
}
async function policy(key,hold,fetchImpl) {
  const id=createHash('sha256').update(key).digest('hex');
  if(cached?.id===id && Date.now()>=cached.at && Date.now()-cached.at<30000) return permittedKey(cached,hold);
  const response=await fetchImpl('https://openrouter.ai/api/v1/key',{
    method:'GET',headers:{Authorization:'Bearer '+key,Accept:'application/json'},
    signal:AbortSignal.timeout(4000),redirect:'error',cache:'no-store',
  });
  if(!response.ok)return false;
  const {data}=await response.json();
  if(!permittedKey(data,hold))return false;
  const {limit,limit_reset,limit_remaining,usage_monthly}=data;
  cached={id,at:Date.now(),limit,limit_reset,limit_remaining,usage_monthly};
  return true;
}
async function extendedQuota(admin,actor) {
  if(!Object.keys(products).some(id=>approvedEdition(id)))return false;
  const plan=await getPlan(admin,actor);
  if(plan?.tier!=='pro_plus')return false;
  const rows=await admin.from('movo_store_entitlements')
    .select('platform,product_id,tier,status,expires_at,environment').eq('user_id',actor);
  return !rows.error && Boolean(platinumAccess(plan,rows.data));
}

async function reserveAI(actor,service,{env=process.env,clientFactory=createClient,fetchImpl=globalThis.fetch}={}) {
  try {
    const url=env.SUPABASE_URL||env.REACT_APP_SUPABASE_URL;
    const key=String(env.OPENROUTER_API_KEY||'').trim();
    if(typeof actor!=='string'||!uuid.test(actor)||!Object.hasOwn(holds,service)||!url||!env.SUPABASE_SERVICE_ROLE_KEY||
       !/^sk-or-[A-Za-z0-9_-]{16,}$/.test(key))return null;
    if(!await policy(key,holds[service],fetchImpl))return null;
    const admin=clientFactory(url,env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
    const extended=await extendedQuota(admin,actor);
    const {data:id,error}=await admin.rpc('movo_reserve_ai_request',{p_actor:actor,p_service:service,p_extended:extended});
    if(error||typeof id!=='string'||!uuid.test(id))return null;
    let closed=false;
    return async usage=>{
      // Only accept cost from the provider's usage envelope. A missing,
      // invalid or lost report retains the full hold, including on timeout.
      const cost=usage?.cost;
      if(closed||!Number.isFinite(cost)||cost<0||cost>1000)return false;
      closed=true;
      try {
        const result=await admin.rpc('movo_record_ai_charge',{p_actor:actor,p_id:id,p_billed:Math.ceil(cost*1e6)});
        return !result.error && result.data===true;
      } catch {return false;}
    };
  } catch {return null;}
}
module.exports={reserveAI,permittedKey};
