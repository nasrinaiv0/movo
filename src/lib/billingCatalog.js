// Catalog reads are safe to repeat; checkout, restore and verification are not retried here.
export async function recoverCatalogRead(read, delay = ms => new Promise(resolve => setTimeout(resolve, ms))) {
  try { return await read(); } catch (error) {
    if (error?.code === 'MB-UNSUPPORTED') throw error;
    // Wait for the native promise to reject before reconnecting; never race a still-active callback.
    await delay(350);
    return read();
  }
}

export function inspectCatalog(configured, raw, platform) {
  const products = [];
  const counts = { unknownProduct: 0, wrongBasePlan: 0, missingPrice: 0, missingOffer: 0 };
  for (const item of Array.isArray(raw) ? raw : []) {
    if (!item || typeof item !== 'object') { counts.unknownProduct++; continue; }
    const productIdentifier = platform === 'android'
      ? (item.planIdentifier || item.productIdentifier) : (item.identifier || item.productIdentifier);
    const entry = configured.find(p => p.productIdentifier === productIdentifier);
    if (!entry) { counts.unknownProduct++; continue; }
    if (platform === 'android' && entry.basePlanId !== item.identifier) { counts.wrongBasePlan++; continue; }
    if (typeof item.priceString !== 'string' || !item.priceString.trim()) { counts.missingPrice++; continue; }
    if (platform === 'android' && (typeof item.offerToken !== 'string' || !item.offerToken.trim())) { counts.missingOffer++; continue; }
    // The current MOVO paywall shows standard recurring prices, not promotional phase terms.
    // Play includes the eligible base plan as an offer with null (or omitted bridge) offerId.
    // Never pick a promo row based on response order; show the exact base quote for this plan.
    if (platform === 'android' && item.offerId != null) continue;
    if (platform === 'android' && products.some(p => p.productIdentifier === productIdentifier)) continue;
    products.push({ ...item, productIdentifier, basePlanId: entry.basePlanId, period: entry.period });
  }
  const matched = new Set(products.map(p => p.productIdentifier)).size;
  return { products, diagnostic: { code: matched === configured.length ? 'MB-READY' : matched ? 'MB-PARTIAL' : 'MB-EMPTY', matched, expected: configured.length, ...counts } };
}

// Native bridge errors can contain receipt or account details. Never surface or log raw SDK text.
export function safeBillingDiagnostic(platform, code, counts = {}) {
  const knownCodes = ['MB-READY', 'MB-PARTIAL', 'MB-EMPTY', 'MB-UNSUPPORTED', 'MB-READ-FAILED', 'MB-CHECKOUT-FAILED'];
  const result = { platform: ['ios', 'android'].includes(platform) ? platform : 'unknown', code: knownCodes.includes(code) ? code : 'MB-READ-FAILED' };
  for (const key of ['matched', 'expected', 'unknownProduct', 'wrongBasePlan', 'missingPrice', 'missingOffer']) {
    if (Number.isSafeInteger(counts[key]) && counts[key] >= 0) result[key] = counts[key];
  }
  return result;
}

export function createCheckoutGuard() {
  let active = false;
  return async operation => {
    if (active) throw new Error('Please wait…');
    active = true;
    try { return await operation(); } finally { active = false; }
  };
}
