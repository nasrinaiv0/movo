'use strict';
const {send,gate,clients,pointsEnabled}=require('../lib/referralAuth');
const {validQr,sealQr,qrKey}=require('../lib/withdrawalQr.cjs');
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const key=()=>qrKey(process.env.MOVO_WITHDRAWAL_QR_KEY);
const enabled=()=>pointsEnabled()&&process.env.MOVO_REFERRAL_WITHDRAWALS_ENABLED==='true'&&Boolean(key());
const PUBLIC_FIELDS='id,points,amount_centavos,state,created_at,updated_at';
const STATUS={withdrawal_region_ineligible:403,account_erasure_pending:409,not_enough_points:409,withdrawal_pending:409,withdrawal_conflict:409,verified_account_required:403,invalid_withdrawal:400};
async function handler(req,res){
 if(!['GET','POST'].includes(req.method)){res.setHeader('Allow','GET, POST');return send(res,405,{error:'method_not_allowed'});}
 if(!gate(req,res,req.method,{maxBytes:4096}))return;
 if(req.headers['x-movo-referral-rewards']!=='2')return send(res,409,{error:'referral_update_required'});
 try{
  const session=await clients(req);
  if(session.error)return send(res,session.status,{error:session.error});
  if(!session.verified)return send(res,403,{error:'verified_account_required'});
  if(req.method==='GET'){
   const {data,error}=await session.admin.from('movo_referral_withdrawals').select(PUBLIC_FIELDS).eq('user_id',session.userId).order('created_at',{ascending:false}).limit(20);
   return error?send(res,503,{error:'withdrawals_unavailable'}):send(res,200,{requests:data||[]});
  }
  if(!enabled())return send(res,503,{error:'withdrawals_unavailable'});
  const {requestId,points,qr}=req.body||{};
  if(typeof requestId!=='string'||!UUID.test(requestId)||!Number.isInteger(points)||points<1000||points>100000||points%1000!==0||!validQr(qr))return send(res,400,{error:'invalid_withdrawal'});
  const id=requestId.toLowerCase(), owner=session.userId.toLowerCase();
  const sealed=sealQr(qr,key(),owner,id);
  const {data,error}=await session.admin.rpc('movo_request_referral_withdrawal',{p_user_id:owner,p_id:id,p_points:points,p_envelope:sealed.envelope,p_digest:sealed.digest});
  if(error){const code=Object.keys(STATUS).find(c=>String(error.message||'').includes(c));return send(res,code?STATUS[code]:503,{error:code||'withdrawals_unavailable'});}
  return send(res,200,data);
 }catch{return send(res,503,{error:'withdrawals_unavailable'});}
}
module.exports=handler;
module.exports.enabled=enabled;
