'use strict';
const { send, gate, clients, pointsEnabled, rewardCodesEnabled } = require('../lib/referralAuth');

module.exports = async function handler(req, res) {
  if (!gate(req, res, 'GET')) return;
  try {
    const session = await clients(req);
    if (session.error) return send(res, session.status, { error: session.error });
    const { data, error } = await session.admin.rpc('movo_referral_points_status', { p_user_id: session.userId });
    if (error) return send(res, 503, { error: 'referral_status_unavailable' });
    const currentClient = req.headers['x-movo-referral-rewards'] === '2';
    return send(res, 200, {
      ...data,
      pointsEnabled: currentClient && pointsEnabled(),
      ...(currentClient && rewardCodesEnabled() ? { rewardCodesEnabled: true } : {}),
    });
  } catch { return send(res, 503, { error: 'referral_status_unavailable' }); }
};
