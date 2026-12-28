'use strict';

// A fixed, one-off lookup. Reuse the existing GET-only, origin-checked,
// paginated Apple client; never invoke signing, provisioning or upload.
const fs = require('node:fs');
const { credentials, rows } = require('./connect.cjs');
const catalog = require('../../src/lib/store-products.json');
const TARGET = catalog['com.nasrinai.movo.pro.monthly'].appleProductId;
const MOVO_APP = '6848014802';

function id(row) {
  if (typeof row?.id !== 'string' || !/^[A-Za-z0-9_-]+$/.test(row.id)) throw Error('Invalid Apple resource ID');
  return row.id;
}
function attribute(row, name) {
  const value = row?.attributes?.[name];
  if (typeof value !== 'string' || !value) throw Error('Missing Apple inventory field');
  return value;
}
async function inventory(api, list = rows) {
  const matches = [], failures = [];
  let apps = [], groups = 0, subscriptions = 0, purchases = 0;
  let movo = false;
  async function read(endpoint, fields) {
    try {
      const data = await list(api, endpoint, { ...fields, limit: 200 });
      if (!Array.isArray(data)) throw Error('Invalid inventory');
      return data;
    } catch { failures.push(endpoint); return []; }
  }
  apps = await read('/v1/apps', { 'fields[apps]': 'name,bundleId' });
  for (const app of apps) {
    let appId, owner;
    try {
      appId = id(app);
      owner = { appId, appName: attribute(app, 'name'), bundleId: attribute(app, 'bundleId') };
      if (appId === MOVO_APP && owner.bundleId === 'com.nasrinai.movo') movo = true;
    } catch { failures.push('app identity'); continue; }
    const groupRows = await read('/v1/apps/' + appId + '/subscriptionGroups', {
      'fields[subscriptionGroups]': 'referenceName',
    });
    groups += groupRows.length;
    for (const group of groupRows) {
      let groupId, groupName;
      try { groupId = id(group); groupName = attribute(group, 'referenceName'); }
      catch { failures.push('group identity'); continue; }
      const products = await read('/v1/subscriptionGroups/' + groupId + '/subscriptions', {
        'fields[subscriptions]': 'name,productId,state,subscriptionPeriod',
      });
      subscriptions += products.length;
      for (const p of products) {
        try {
          if (attribute(p, 'productId') === TARGET) matches.push({ ...owner, groupId, groupName,
            recordId: id(p), name: attribute(p, 'name'), kind: 'subscription',
            state: attribute(p, 'state'), period: attribute(p, 'subscriptionPeriod') });
        } catch { failures.push('subscription record'); }
      }
    }
    const items = await read('/v1/apps/' + appId + '/inAppPurchasesV2', {
      'fields[inAppPurchases]': 'name,productId,state,inAppPurchaseType',
    });
    purchases += items.length;
    for (const p of items) {
      try {
        if (attribute(p, 'productId') === TARGET) matches.push({ ...owner, recordId: id(p),
          name: attribute(p, 'name'), kind: attribute(p, 'inAppPurchaseType'), state: attribute(p, 'state') });
      } catch { failures.push('purchase record'); }
    }
  }
  if (!movo) failures.push('Expected MOVO app not visible');
  return { target: TARGET, status: failures.length ? 'INCOMPLETE' : matches.length ? 'FOUND' : 'NOT_VISIBLE',
    appsScanned: apps.length, groupsScanned: groups, subscriptionsScanned: subscriptions,
    purchasesScanned: purchases, matches, failures };
}
async function main(env) {
  const report = await inventory(credentials(env));
  // JSON escaping prevents remote metadata from injecting workflow commands.
  // Do not print raw API errors, authentication headers, credentials or other products.
  const json = JSON.stringify(report);
  console.log('Apple product lookup: ' + json);
  if (env.GITHUB_STEP_SUMMARY) fs.appendFileSync(env.GITHUB_STEP_SUMMARY,
    '## MOVO Gold Monthly — read-only product search\n\n' +
    'Scope: apps visible to the configured team key; deleted/reserved or inaccessible records may not be returned.\n\n' +
    '    ' + json.replace(/[<>]/g, c => c === '<' ? '\\u003c' : '\\u003e') + '\n');
  if (report.status === 'INCOMPLETE') process.exitCode = 1;
}
if (require.main === module) main(process.env).catch(() => {
  console.error('Apple product lookup could not authenticate or complete. No changes attempted.');
  process.exitCode = 1;
});
module.exports = { inventory, TARGET };
