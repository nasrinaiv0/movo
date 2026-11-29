const { patchSubscriptionSource, verifyTaggedSource, oldSelection, newSelection, oldResolver, newResolver } = require('../../scripts/patch-android-subscription-offers.cjs');

test('locked native subscription patch is exact, idempotent, and rejects drift', () => {
  const fixture = 'before\n' + oldResolver + '\n' + oldSelection + 'after';
  const patched = patchSubscriptionSource(fixture);
  expect(patched).toBe('before\n' + newResolver + '\n' + newSelection + 'after');
  expect(patchSubscriptionSource(patched)).toBe(patched);
  expect(() => patchSubscriptionSource('upstream drift')).toThrow();
  expect(() => patchSubscriptionSource(fixture + oldSelection)).toThrow();
  expect(() => patchSubscriptionSource(fixture + oldResolver)).toThrow();
  expect(() => patchSubscriptionSource(fixture.replace(oldResolver, newResolver))).toThrow();
  expect(() => verifyTaggedSource(patched)).toThrow(/fingerprint/);
  expect(patched).toContain('getSubscriptionOfferDetails()');
  expect(patched).toContain('getOfferId');
  expect(patched).toContain('getOfferToken');
  expect(patched).toContain('productIdentifier.equals(productDetailsItem.getProductId())');
  expect(patched).not.toContain('get(0)');
});
