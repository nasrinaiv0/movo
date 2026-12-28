'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { inventory, TARGET } = require('./find-product.cjs');
test('looks up the current MOVO Apple Gold Monthly ID', () => {
  assert.equal(TARGET, 'com.nasrinai.movo.pro.monthly.v2');
});
const row = (id, attributes) => ({ id, attributes });
const app = row('6848014802', { name: 'MOVO', bundleId: 'com.nasrinai.movo' });
const other = row('999', { name: 'Other sample app', bundleId: 'com.example.other' });
const group = row('42', { referenceName: 'Sample group' });
const sub = row('17', { productId: TARGET, name: 'Gold Monthly', state: 'READY_TO_SUBMIT', subscriptionPeriod: 'ONE_MONTH' });
const purchase = row('18', { productId: TARGET, name: 'Old draft', state: 'MISSING_METADATA', inAppPurchaseType: 'NON_RENEWING_SUBSCRIPTION' });
function fake({ apps = [app, other], subscriptions = [], purchases = [], failing } = {}) {
  return async (_, path, params) => {
    assert.equal(params.limit, 200);
    if (path === failing) throw Error('simulated failure');
    if (path === '/v1/apps') return apps;
    if (path.endsWith('/subscriptionGroups')) return path.includes('/999/') ? [group] : [];
    if (path === '/v1/subscriptionGroups/42/subscriptions') return subscriptions;
    if (path.endsWith('/inAppPurchasesV2')) return path.includes('/6848014802/') ? purchases : [];
    throw Error('unexpected endpoint');
  };
}
test('finds exact subscription in another app and IAP in MOVO', async () => {
  const result = await inventory({}, fake({ subscriptions: [sub, row('20',{...sub.attributes, productId: 'com.nasrinai.movo.pro.monthly'})], purchases: [purchase] }));
  assert.equal(result.status, 'FOUND');
  assert.equal(result.matches.length, 2);
  assert.equal(result.matches[0].appId, '6848014802');
  assert.equal(result.matches[1].groupId, '42');
  assert.equal(result.matches[1].appId, '999');
});
test('not visible does not assert that ID is available', async () => {
  const result = await inventory({}, fake());
  assert.equal(result.status, 'NOT_VISIBLE');
  assert.equal(result.appsScanned, 2);
  assert.equal(result.matches.length, 0);
});
test('permission or traversal failure is incomplete, even with a match', async () => {
  const result = await inventory({}, fake({ purchases: [purchase], failing: '/v1/subscriptionGroups/42/subscriptions' }));
  assert.equal(result.status, 'INCOMPLETE');
  assert.equal(result.matches.length, 1);
});
test('missing MOVO identity and malformed product do not produce false negative', async () => {
  assert.equal((await inventory({}, fake({ apps: [other] }))).status, 'INCOMPLETE');
  assert.equal((await inventory({}, fake({ subscriptions: [row('1', {name:'bad'})] }))).status, 'INCOMPLETE');
});
