'use strict';
const { createClient } = require('@supabase/supabase-js');
const activeSession = require('../_lib/activeSession');
const { getPlan } = require('../lib/planAccess');
const { platinumAccess } = require('../lib/platinum');

// Device-only switching. Authorize one exact set of independent sign-ins without
// a durable cloud directory, a transfer of entitlements or any cross-user query.
// Only the sponsor's subscription is read. Each token is independently checked
// by Auth. The response is never accepted as authority for a database action.
const token = s => typeof s === 'string' && s.length >= 20 && s.length <= 8192 && /^[A-Za-z0-9._-]+$/.test(s);
const options = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
module.exports = async function handler(req, res) {
  const send = (status, body) => res.status(status).json(body);
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return send(405, { error:'method_not_allowed' }); }
  const sponsor = /^Bearer (\S+)$/i.exec(req.headers.authorization || '')?.[1];
  if (!token(sponsor)) return send(401, { error:'sign_in_required' });
  const members = req.body?.members;
  if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || '') ||
      !Array.isArray(members) || members.length < 1 || members.length > 2 ||
      Object.keys(req.body).length !== 1 || !members.every(token) ||
      new Set([sponsor, ...members]).size !== 1 + members.length) {
    return send(400, { error:'invalid_group' });
  }
  const url = process.env.SUPABASE_URL || process.env.REACT_APP_SUPABASE_URL;
  const anon = process.env.SUPABASE_ANON_KEY || process.env.REACT_APP_SUPABASE_ANON_KEY;
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
  try {
    if (!url || !anon || !service) throw new Error('unavailable');
    const auth = createClient(url, anon, options);
    const identify = async access => {
      const { data, error } = await activeSession(auth, access);
      return error || data?.user?.is_anonymous ? null : data?.user?.id;
    };
    const owner = await identify(sponsor);
    if (!owner) return send(401, { error:'sign_in_required' });
    const admin = createClient(url, service, options);
    const plan = await getPlan(admin, owner);
    const { data, error } = await admin.from('movo_store_entitlements')
      .select('platform,product_id,tier,status,expires_at,environment').eq('user_id',owner).eq('environment','production');
    if (error) throw new Error('unavailable');
    const grant = platinumAccess(plan, data);
    if (!grant) return send(403, { error:'platinum_required' });
    const users = [owner, ...await Promise.all(members.map(identify))];
    if (users.some(id => !id) || new Set(users).size !== users.length) return send(401, { error:'reauthenticate' });
    const until = Math.min(Date.now() + 15 * 60 * 1000, Date.parse(grant.expiresAt));
    return send(200, { users, until });
  } catch {
    return send(503, { error:'temporarily_unavailable' });
  }
};
