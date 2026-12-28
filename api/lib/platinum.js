'use strict';
const products = require('../_lib/store-products');

// The four established subscriptions retain the same privileges even if a
// catalog edit incorrectly attaches an edition to one of their records.
const established = new Set([
  'com.nasrinai.movo.pro.monthly', 'com.nasrinai.movo.pro.monthly.v2', 'com.nasrinai.movo.pro.annual',
  'com.nasrinai.movo.proplus.monthly', 'com.nasrinai.movo.proplus.annual',
]);

function approvedEdition(id, table = products) {
  if (typeof id !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9._-]{1,199}$/.test(id) ||
      established.has(id) || !Object.hasOwn(table, id)) return false;
  const row = table[id];
  return row?.edition === 'platinum' && row.tier === 'pro_plus' &&
    ['monthly','annual'].includes(row.period) && /^[a-z0-9][a-z0-9-]{0,62}$/.test(row.basePlanId || '');
}

// Called only on service-role results already scoped to the authenticated
// customer. A legacy label, profile badge, manual plan or trial is insufficient.
function platinumAccess(plan, rows, now = Date.now(), table = products) {
  const boundary = Date.parse(plan?.expiresAt);
  if (plan?.tier !== 'pro_plus' || plan.active !== true || !(boundary > now) || !Array.isArray(rows)) return null;
  let end = 0;
  for (const row of rows) {
    if (!['apple','google'].includes(row?.platform) || row.environment !== 'production' ||
        row.tier !== 'pro_plus' || !['active','grace_period'].includes(row.status) ||
        !approvedEdition(row.product_id, table)) continue;
    const expiry = Math.min(Date.parse(row.expires_at), boundary);
    if (expiry > end) end = expiry;
  }
  return end > now ? { edition: 'platinum', expiresAt: new Date(end).toISOString() } : null;
}

module.exports = { approvedEdition, platinumAccess };
