import { apiUrl } from './platform';

import { createMarketFeed } from './marketFeed';

const feed = createMarketFeed(apiUrl('/api/crypto'), 'crypto', 3 * 60_000);
const quotes = new Map();
export const clearCryptoCache = () => { quotes.clear(); feed.clear(); };
feed.onDisabled(()=>quotes.clear());
export function cachedMarket(quote,now=Date.now()) {
  const item=quotes.get(quote);
  return item && now>=item.at && now-item.at<15*60000 ? item : null;
}

function finite(value) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}
function validCoin(coin) {
  return coin && typeof coin.id === 'string' && /^[a-z0-9]+-[a-z0-9-]{1,90}$/.test(coin.id)
    && typeof coin.name === 'string' && typeof coin.symbol === 'string'
    && finite(coin.price) && (coin.updatedAt === null || (typeof coin.updatedAt === 'string' && Number.isFinite(Date.parse(coin.updatedAt))));
}
function normalizeMarket(payload) {
  if (!payload || !Array.isArray(payload.coins)) throw new Error('invalid_market_response');
  return payload.coins.filter(validCoin).slice(0, 100);
}
export async function loadCryptoMarkets(quote = 'PHP', options = {}) {
  const payload = await feed.request({ action: 'markets', quote: String(quote).toUpperCase(), limit: '100' }, options);
  const coins=normalizeMarket(payload);
  const currency=String(quote).toUpperCase();
  if (!payload.stale && !options.signal?.aborted) quotes.set(currency,{at:Date.now(),coins});
  return { ...payload, coins };
}
export async function loadCryptoCoin(id, quote = 'PHP', options = {}) {
  if (typeof id !== 'string' || !/^[a-z0-9]+-[a-z0-9-]{1,90}$/.test(id)) throw new Error('invalid_coin_id');
  const payload = await feed.request({ action: 'coin', id, quote: String(quote).toUpperCase() }, options);
  if (!validCoin(payload.coin)) throw new Error('invalid_coin_response');
  return payload;
}
export async function loadCryptoHistory(id, quote = 'PHP', days = 7, options = {}) {
  const boundedDays = Math.max(1, Math.min(365, Number(days) || 7));
  const payload = await feed.request({ action: 'history', id, quote: String(quote).toUpperCase(), days: String(boundedDays) }, options);
  const points = Array.isArray(payload.points) ? payload.points.filter((point) =>
    point && typeof point.date === 'string' && Number.isFinite(Date.parse(point.date)) && finite(point.price)
  ).slice(0, 370) : [];
  return { ...payload, points };
}
export function sortCryptoCoins(coins, sort = 'rank') {
  const rows = Array.isArray(coins) ? [...coins] : [];
  const getters = {
    rank: (a, b) => (a.rank || Infinity) - (b.rank || Infinity),
    price: (a, b) => b.price - a.price,
    change: (a, b) => (b.change24h ?? -Infinity) - (a.change24h ?? -Infinity),
    marketCap: (a, b) => (b.marketCap ?? -Infinity) - (a.marketCap ?? -Infinity)
  };
  return rows.sort(getters[sort] || getters.rank);
}
export const CRYPTO_PROVIDER = 'CoinBeacon';
