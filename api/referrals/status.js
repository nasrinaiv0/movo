'use strict';
const { send, gate, clients, pointsEnabled, rewardCodesEnabled } = require('../lib/referralAuth');
const {enabled: withdrawalsEnabled}=require('./withdrawal');

module.exports = async function handler(req, res) {
  if (!gate(req, res, 'GET')) return;
  try {
    const session = await clients(req);
    if (session.error) return send(res, session.status, { error: session.error });
    const { data, error } = await session.admin.rpc('movo_referral_points_status', { p_user_id: session.userId });
    if (error) return send(res, 503, { error: 'referral_status_unavailable' });
    const currentClient = req.headers['x-movo-referral-rewards'] === '2';
    let schemaReady=false;
    if(currentClient && (rewardCodesEnabled() || withdrawalsEnabled())) {
      const readiness=await session.admin.rpc('movo_referral_withdrawals_ready');
      schemaReady=!readiness.error && readiness.data===true;
    }
    let cashReady=false;
    if(schemaReady && withdrawalsEnabled() && session.verified) {
      const eligibility=await session.admin.rpc('movo_withdrawal_eligible',{p_user_id:session.userId});
      cashReady=!eligibility.error && eligibility.data===true;
    }
    let codeCapability={};
    if(currentClient && schemaReady && rewardCodesEnabled() && session.verified) {
      const used=await session.admin.rpc('movo_referral_code_used',{p_user_id:session.userId});
      if(!used.error && typeof used.data==='boolean') codeCapability={rewardCodesEnabled:true,referralCodeUsed:used.data};
    }
    return send(res, 200, {
      ...(cashReady ? { withdrawalsEnabled:true } : {}),
      ...data,
      pointsEnabled: currentClient && pointsEnabled(),
      ...codeCapability,
    });
  } catch { return send(res, 503, { error: 'referral_status_unavailable' }); }
};
