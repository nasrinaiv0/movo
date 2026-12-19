import products from './store-products.json';
import { money } from './format';
import { PLAN_LABELS } from './planAccess';

const PRICE_CACHE = 'movo.store-prices.v1';
// Published PHP base plans for offline display only. Acquisition offers are account-specific.
const REFERENCE_PHP = {
  pro: { monthly: 99, annual: 950 },
  pro_plus: { monthly: 149, annual: 1788 },
};
export const STORE_OFFER_CHANGED = 'store_offer_changed';

/** Display metadata only. Cached and reference amounts cannot start checkout. */
export function displayStoreProducts(current = []) {
  let cached = [];
  try { cached = JSON.parse(localStorage.getItem(PRICE_CACHE)) || []; } catch { /* use published PHP pricing */ }
  if (!Array.isArray(cached)) cached = [];
  return STORE_PRODUCTS.filter(item => !item.edition).map(item => {
    const fresh = current.find(p => p.productIdentifier === item.productIdentifier && p.priceString);
    if (fresh) return { ...item, ...fresh, priceSource: 'store' };
    const previous = cached.find(p => p.productIdentifier === item.productIdentifier && typeof p.priceString === 'string' && p.priceString.length < 120);
    if (previous) return { ...item, ...previous, title: PLAN_LABELS[item.tier], priceSource: 'cached' };
    const price = REFERENCE_PHP[item.tier][item.period];
    return { ...item, title: PLAN_LABELS[item.tier], price, priceString: money(price, 'PHP'), currencyCode: 'PHP', priceSource: 'reference' };
  });
}

export function cacheStorePrices(items) {
  const prices = items.filter(p => STORE_PRODUCT_BY_ID[p.productIdentifier] && typeof p.priceString === 'string').map(p => ({
    productIdentifier: p.productIdentifier, price: p.price, priceString: p.priceString, currencyCode: p.currencyCode
  }));
  if (!prices.length) return;
  try { localStorage.setItem(PRICE_CACHE, JSON.stringify(prices)); } catch { /* reference amounts remain available */ }
}

export const STORE_PRODUCTS = Object.entries(products).map(([productIdentifier, value]) => ({
  productIdentifier,
  ...value,
}));

export const STORE_PRODUCT_BY_ID = Object.fromEntries(
  STORE_PRODUCTS.map((product) => [product.productIdentifier, product]),
);

/** Compare only matching currencies and equally current price sources. */
export function annualSavingPercent(pairs) {
  const known = (pairs || []).filter(({ monthly, annual }) =>
    Number.isFinite(monthly?.price) && monthly.price > 0 && Number.isFinite(annual?.price) && annual.price > 0 &&
    monthly.currencyCode && monthly.currencyCode === annual.currencyCode && monthly.priceSource === annual.priceSource);
  if (!known.length) return 0;
  return Math.max(0, ...known.map(({ monthly, annual }) => Math.round((1 - annual.price / (monthly.price * 12)) * 100)));
}
