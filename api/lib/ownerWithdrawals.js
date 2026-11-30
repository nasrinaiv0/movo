'use strict';
const {qrKey,openQr}=require('./withdrawalQr.cjs');
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const FIELDS='id,user_id,points,amount_centavos,state,processing_actor,created_at,updated_at,payout_reference';
const STATES={approve:'pending',begin:'approved',reject:null,paid:'processing',failed:'processing'};
module.exports=async function ownerWithdrawals(req,res,admin,reply,body,actor){
 if(req.method==='GET'){
  if(req.query?.id!==undefined){
   if(typeof req.query.id!=='string'||!UUID.test(req.query.id))return reply(res,400,{error:'invalid_withdrawal'});
   const {data,error}=await admin.from('movo_referral_withdrawals').select(FIELDS+',qr_envelope').eq('id',req.query.id).maybeSingle();
   if(error||!data)return reply(res,404,{error:'withdrawal_unavailable'});
   if(!data.qr_envelope||!data.user_id||data.state==='processing'&&data.processing_actor!==actor)return reply(res,409,{error:'withdrawal_conflict'});
   const key=qrKey(process.env.MOVO_WITHDRAWAL_QR_KEY);
   if(!key)return reply(res,503,{error:'withdrawals_unavailable'});
   try{
    const qr=openQr(data.qr_envelope,key,data.user_id,data.id);
    const {error:auditError}=await admin.from('movo_referral_withdrawal_events').insert({withdrawal_id:data.id,actor_id:actor,action:'qr_view'});
    if(auditError)return reply(res,503,{error:'withdrawals_unavailable'});
    return reply(res,200,{id:data.id,qr});
   }catch{return reply(res,503,{error:'withdrawals_unavailable'});}
  }
  const {data,error}=await admin.from('movo_referral_withdrawals').select(FIELDS).order('created_at',{ascending:false}).limit(100);
  return error?reply(res,503,{error:'withdrawals_unavailable'}):reply(res,200,{requests:data||[]});
 }
 const action=String(body.action||'').replace(/^withdrawal_/,'');
 if(!Object.hasOwn(STATES,action)||typeof body.id!=='string'||!UUID.test(body.id)||
    (action==='reject'?!['pending','approved'].includes(body.expected):body.expected!==STATES[action])||
    body.confirmed!==true)return reply(res,400,{error:'invalid_withdrawal'});
 // Stop new approvals/payment claims if operations are paused; allow reconciliation of existing processing requests.
 if(['approve','begin'].includes(action)&&(process.env.MOVO_REFERRAL_WITHDRAWALS_ENABLED!=='true'||!qrKey(process.env.MOVO_WITHDRAWAL_QR_KEY)))return reply(res,503,{error:'withdrawals_unavailable'});
 const reference=action==='paid'&&typeof body.reference==='string'?body.reference.trim().toUpperCase():null;
 if(action==='paid'&&!/^[A-Z0-9-]{6,80}$/.test(reference||''))return reply(res,400,{error:'invalid_payout_reference'});
 const {data,error}=await admin.rpc('movo_transition_referral_withdrawal',{p_id:body.id,p_actor:actor,p_action:action,p_expected:body.expected,p_reference:reference});
 if(error)return reply(res,409,{error:'withdrawal_conflict'});
 return reply(res,200,data);
};
