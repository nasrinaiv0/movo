const { patchSubscriptionSource, oldSelection, newSelection } = require('../../scripts/patch-android-subscription-offers.cjs');

test('locked native subscription patch is exact, idempotent, and rejects drift', () => {
  const fixture = 'before\n' + oldSelection + 'after';
  const patched = patchSubscriptionSource(fixture);
  expect(patched).toBe('before\n' + newSelection + 'after');
  expect(patchSubscriptionSource(patched)).toBe(patched);
  expect(() => patchSubscriptionSource('upstream drift')).toThrow();
  expect(() => patchSubscriptionSource(fixture + oldSelection)).toThrow();
  expect(patched).toContain('getSubscriptionOfferDetails()');
  expect(patched).toContain('getOfferId');
  expect(patched).toContain('getOfferToken');
  expect(patched).not.toContain('get(0)');
});
