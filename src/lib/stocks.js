import { apiUrl } from './platform';
import { createMarketFeed } from './marketFeed';

const api = apiUrl('/api/stocks');
const prices = createMarketFeed(api, 'stocks', 60_000);
// The company directory has an independent source when quotes are unavailable.
const directory = createMarketFeed(api, 'stocks', 60_000);
export const onStockFeedDisabled = prices.onDisabled;
export const isStockFeedDisabled = prices.isDisabled;

export async function searchStocks(query, options = {}) {
  const term = String(query || '').trim();
  if (!term) return [];
  const data = await directory.request({ action: 'search', query: term }, options);
  return Array.isArray(data.results) ? data.results : [];
}

export async function loadStockQuote(symbol, options = {}) {
  const data = await prices.request({
    action: 'quote', symbol: String(symbol).toUpperCase(), quote: 'USD',
  }, options);
  if (!Number.isFinite(data.quote?.price)) throw new Error('invalid_stock_quote');
  return data;
}

export async function loadStockHistory(symbol, outputsize = 90, options = {}) {
  const data = await prices.request({
    action: 'history', symbol: String(symbol).toUpperCase(),
    outputsize: String(Math.max(2, Math.min(500, outputsize))),
  }, options);
  const points = Array.isArray(data.points)
    ? data.points.filter(point => point && typeof point.date === 'string' && Number.isFinite(point.price))
    : [];
  return { ...data, points };
}

export function clearStocksCache() {
  prices.clear();
  directory.clear();
}
