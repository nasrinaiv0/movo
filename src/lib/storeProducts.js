import products from './store-products.json';

export const STORE_OFFER_CHANGED = 'store_offer_changed';

// Keep unavailable periods visible for retry, without inventing a price.
export function displayStoreProducts(current = []) {
  return STORE_PRODUCTS.filter(item => !item.edition).map(item => {
    const quote = current.find(p => p.productIdentifier === item.productIdentifier &&
      typeof p.priceString === 'string' && p.priceString.trim());
    return quote ? { ...quote, ...item, priceSource: 'store' } : { ...item, priceSource: 'unavailable' };
  });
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
