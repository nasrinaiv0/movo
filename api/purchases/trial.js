'use strict';
// Older clients may still POST after dismissing the plans screen. Never turn
// that request into an entitlement or a store purchase.
module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store, private');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ error: 'method_not_allowed' }); }
  return res.status(410).json({ error: 'native_subscription_required' });
};
