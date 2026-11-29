import { mergePreferences, unionById, cloudSafePreferences } from './prefsMerge';

const D = { theme: 'system', cardStyles: {}, accountStyles: {}, layouts: {}, cardBankLinks: {}, budgets: [], subscriptions: [], readIds: [], pushed: [], notifSeenAt: '', onboarded: false };

test('keeps this device’s cached work when the account copy arrives', () => {
  const local = { theme: 'dark', cardStyles: { a: 'mint' }, cardBankLinks: { cardA: 'bankA' }, subscriptions: [{ id: 's1', name: 'Local' }, { id: 's2', name: 'Only here' }], readIds: ['n1'], notifSeenAt: '2026-10-30T10:00:00Z' };
  const cloud = { theme: 'light', cardStyles: { b: 'ink' }, cardBankLinks: { cardB: 'bankB' }, subscriptions: [{ id: 's1', name: 'Account' }], readIds: ['n2'], notifSeenAt: '2026-10-29T10:00:00Z' };
  const m = mergePreferences(D, local, cloud);
  expect(m.theme).toBe('light');
  expect(m.cardStyles).toEqual({ a: 'mint', b: 'ink' });
  expect(m.cardBankLinks).toEqual({ cardA: 'bankA', cardB: 'bankB' });
  expect(m.subscriptions).toEqual([{ id: 's1', name: 'Account' }, { id: 's2', name: 'Only here' }]);
  expect(m.readIds.sort()).toEqual(['n1', 'n2']);
  expect(m.notifSeenAt).toBe('2026-10-30T10:00:00Z');
  expect(m.onboarded).toBe(true);
});

test('ignores malformed values', () => {
  const m = mergePreferences(D, { budgets: 'x', layouts: [] }, { budgets: [null, { id: 3 }, { id: 'b' }], readIds: [1, 'r'] });
  expect(m.budgets).toEqual([{ id: 'b' }]);
  expect(m.layouts).toEqual({});
  expect(m.readIds).toEqual(['r']);
});

test('unionById puts the account copy first and caps the list', () => {
  expect(unionById([{ id: 'a', v: 1 }], [{ id: 'a', v: 2 }, { id: 'b' }], 1)).toEqual([{ id: 'a', v: 1 }]);
});

test('device automation keys never sync with account preferences', () => {
  expect(cloudSafePreferences({ theme: 'dark', autoLogKey: 'device-secret', autoLog: true })).toEqual({ theme: 'dark', autoLog: true });
  const merged = mergePreferences(D, { autoLogKey: 'this-device-key' }, cloudSafePreferences({ autoLogKey: 'other-device-key', theme: 'light' }));
  expect(merged.autoLogKey).toBe('this-device-key');
});

test('large local QR data URLs are excluded from cloud preferences while private object paths sync', () => {
  const { accountQrCodes, accountQrPending } = cloudSafePreferences({
    accountQrPending: { localBank: true },
    accountQrCodes: {
      localBank: 'data:image/png;base64,AAAA',
      cloudBank: '123e4567-e89b-42d3-a456-426614174000/123e4567-e89b-42d3-a456-426614174001/123e4567-e89b-42d3-a456-426614174002.png',
    },
  });
  expect(accountQrPending).toBeUndefined();
  expect(accountQrCodes.localBank).toBeUndefined();
  expect(accountQrCodes.cloudBank).toContain('/123e4567-e89b-42d3-a456-426614174002.png');
});


test('keeps cloud sync pause preference local to this device', () => {
  expect(cloudSafePreferences({ cloudSyncEnabled: false, profilePhoto: 'data:image/jpeg;base64,abc', theme: 'dark' })).toEqual({ theme: 'dark' });
});

test('membership cards and per-card reward rules survive sign-in preference merging', () => {
  const local = { membershipCards: [{ id: 'petron-id', name: 'Petron', points: '30' }], loyaltyRewardRules: { 'petron-id': { enabled: true, pointsPer100: '2' } } };
  const cloud = { membershipCards: [{ id: 'starbucks-id', name: 'Starbucks', points: '5' }], loyaltyRewardRules: { 'starbucks-id': { enabled: true, pointsPer100: '1' } } };
  const merged = mergePreferences({ ...D, membershipCards: [], loyaltyRewardRules: {} }, local, cloud);
  expect(merged.membershipCards.map(card => card.id)).toEqual(['starbucks-id', 'petron-id']);
  expect(merged.loyaltyRewardRules).toEqual({ 'petron-id': local.loyaltyRewardRules['petron-id'], 'starbucks-id': cloud.loyaltyRewardRules['starbucks-id'] });
});

test('merges separate per-account cashback edits without losing either account', () => {
  const local = { cashbackRules: { 'bank-1': { enabled: false, rate: '4', presetId:'bpi-amore' } } };
  const cloud = { cashbackRules: { 'card-2': { enabled: false, rate: '8.88', presetId:'eastwest-visa' } } };
  const result = mergePreferences(D,local,cloud);
  expect(result.cashbackRules['bank-1']).toEqual(local.cashbackRules['bank-1']);
  expect(result.cashbackRules['card-2']).toEqual(cloud.cashbackRules['card-2']);
});

test('the newest Terms acceptance wins, so accepting on one device covers the others', () => {
  const merged = mergePreferences({ ...D, legalAccepted: '', legalAcceptedAt: '' },
    { legalAccepted: '', legalAcceptedAt: '' }, { legalAccepted: '2026-11-11', legalAcceptedAt: '2026-11-11T08:00:00.000Z' });
  expect(merged.legalAccepted).toBe('2026-11-11');
  const older = mergePreferences(D, { legalAccepted: '2026-11-11', legalAcceptedAt: '2026-11-11T08:00:00.000Z' }, { legalAccepted: '2026-11-06', legalAcceptedAt: '2026-11-06T08:00:00.000Z' });
  expect(older.legalAccepted).toBe('2026-11-11');
});

test('a stale cloud icon cannot replace the confirmed selection on this device', () => {
  const local = { appIcon: 'gold', theme: 'dark' };
  const cloud = cloudSafePreferences({ appIcon: 'default', theme: 'light' });
  expect(cloud).toEqual({ theme: 'light' });
  expect(mergePreferences({ ...D, appIcon: 'default' }, local, cloud).appIcon).toBe('gold');
  expect(mergePreferences({ ...D, appIcon: 'default' }, {}, cloudSafePreferences({ appIcon: 'platinum' })).appIcon).toBe('default');
  expect(cloudSafePreferences(local)).toEqual({ theme: 'dark' });
});
