// Catalog reads are safe to repeat; checkout, restore and verification are not retried here.
export async function recoverCatalogRead(read, delay = ms => new Promise(resolve => setTimeout(resolve, ms))) {
  try { return await read(); } catch (error) {
    if (error?.code === 'MB-UNSUPPORTED') throw error;
    // Wait for the native promise to reject before reconnecting; never race a still-active callback.
    await delay(350);
    return read();
  }
}

// Capgo 8.10 maps StoreKit and Play subscription periods to month=2, year=3.
// Only promise the existing one-month Gold offer with an actual renewal quote.
function goldFreeMonth(item, entry, platform) {
  const intro = item.introductoryPrice;
  const renewal = item.subscriptionPeriod;
  if (entry.tier !== 'pro' || !Number.isFinite(item.price) || item.price <= 0 ||
      !item.currencyCode || item.subscriptionBillingCycles > 0 ||
      renewal?.numberOfUnits !== 1 || renewal.unit !== (entry.period === 'annual' ? 3 : 2) ||
      intro?.type !== 0 || intro.paymentMode !== 0 || intro.price !== 0 ||
      intro.subscriptionPeriod?.unit !== 2 || intro.subscriptionPeriod.numberOfUnits !== 1) return false;
  // StoreKit automatically applies eligible introductory offers. Play returns
  // eligible rows with distinct tokens and may use zero cycles for a single phase.
  if (platform === 'ios') return item.introEligibility === 2 && intro.numberOfPeriods === 1;
  return platform === 'android' && typeof item.offerId === 'string' && !!item.offerId.trim() &&
    intro.identifier === item.offerId && [0, 1].includes(intro.numberOfPeriods);
}

export function inspectCatalog(configured, raw, platform) {
  const products = [];
  const trials = new Map();
  const counts = { unknownProduct: 0, wrongBasePlan: 0, missingPrice: 0, missingOffer: 0 };
  for (const item of Array.isArray(raw) ? raw : []) {
    if (!item || typeof item !== 'object') { counts.unknownProduct++; continue; }
    const productIdentifier = platform === 'android'
      ? (item.planIdentifier || item.productIdentifier) : (item.identifier || item.productIdentifier);
    const entry = configured.find(p => p.productIdentifier === productIdentifier);
    if (!entry) { counts.unknownProduct++; continue; }
    if (platform === 'android' && entry.basePlanId !== item.identifier) { counts.wrongBasePlan++; continue; }
    if (typeof item.priceString !== 'string' || !item.priceString.trim()) { counts.missingPrice++; continue; }
    // StoreKit must supply the real renewal period and price; an ID alone is not a billing quote.
    if (platform === 'ios' && (!Number.isFinite(item.price) || item.price <= 0 ||
        typeof item.currencyCode !== 'string' || !item.currencyCode.trim() ||
        item.subscriptionPeriod?.numberOfUnits !== 1 ||
        item.subscriptionPeriod?.unit !== (entry.period === 'annual' ? 3 : 2))) { counts.missingPrice++; continue; }
    if (platform === 'android' && (typeof item.offerToken !== 'string' || !item.offerToken.trim())) { counts.missingOffer++; continue; }
    const freeMonth = goldFreeMonth(item, entry, platform);
    const product = { ...item, productIdentifier, basePlanId: entry.basePlanId, period: entry.period, freeMonth };
    if (platform === 'android' && item.offerId != null) {
      // Never choose a promotion by response order, or copy trial terms to a paid token.
      if (freeMonth) {
        const prior = trials.get(productIdentifier);
        trials.set(productIdentifier, prior === undefined || prior?.offerToken === product.offerToken ? product : null);
      }
      continue;
    }
    if (!products.some(p => p.productIdentifier === productIdentifier)) products.push(product);
  }
  for (const [id, trial] of trials) {
    if (!trial) continue;
    const index = products.findIndex(p => p.productIdentifier === id);
    if (index === -1) products.push(trial);
    else if (products[index].offerToken !== trial.offerToken && products[index].price === trial.price &&
      products[index].currencyCode === trial.currencyCode) products[index] = trial;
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
