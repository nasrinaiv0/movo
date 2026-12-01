'use strict';
const { createHash } = require('node:crypto');
const { send, gate, clients, rewardCodesEnabled } = require('../lib/referralAuth');

const STATUS = { referral_code_already_used: 409, account_erasure_pending: 409, invalid_reward_code: 400, verified_account_required: 403, too_many_attempts: 429 };

module.exports = async function handler(req, res) {
  if (!gate(req, res, 'POST', { points: true, maxBytes: 512 })) return;
  if (!rewardCodesEnabled()) return send(res, 503, { error: 'reward_codes_unavailable' });
  const raw = req.body?.code;
  const code = typeof raw === 'string' && raw.length <= 64 ? raw.trim().toUpperCase() : '';
  if (!/^MOVO-[A-Z2-7]{16}$/.test(code)) return send(res, 400, { error: 'invalid_reward_code' });

  try {
    const session = await clients(req);
    if (session.error) return send(res, session.status, { error: session.error });
    if (!session.verified) return send(res, 403, { error: 'verified_account_required' });
    // Fail closed if only the legacy, repeatable-campaign migration is installed.
    const ready = await session.admin.rpc('movo_referral_withdrawals_ready');
    if (ready.error || ready.data !== true) return send(res, 503, { error: 'reward_codes_unavailable' });
    const { data, error } = await session.admin.rpc('movo_claim_reward_code', {
      p_user_id: session.userId,
      p_code_hash: createHash('sha256').update(code).digest('hex'),
    });
    if (!error && Object.hasOwn(STATUS, data?.error)) return send(res, STATUS[data.error], { error: data.error });
    if (error || typeof data?.alreadyClaimed !== 'boolean' || !Number.isInteger(data.pointsAdded)
        || !Number.isInteger(data.points)) return send(res, 503, { error: 'reward_codes_unavailable' });
    return send(res, 200, { alreadyClaimed: data.alreadyClaimed, pointsAdded: data.pointsAdded, points: data.points });
  } catch {
    return send(res, 503, { error: 'reward_codes_unavailable' });
  }
};
