import { CapacitorHttp } from '@capacitor/core';
import { nativePlatform } from './platform';

const ROOT = 'https://api.marketdata.app/v1/stocks/candles/D/';
const DAY = 24 * 60 * 60 * 1000;
const US_EXCHANGES = new Set(['NASDAQ', 'NYSE', 'NYSE AMERICAN', 'NYSE ARCA', 'AMEX', 'BATS', 'CBOE']);

export function supportsPrivateStockFeed() {
  return ['android', 'ios'].includes(nativePlatform());
}

function marketSymbol(value) {
  const symbol = String(value || '').trim().toUpperCase();
  const [ticker, exchange, ...extra] = symbol.split(':');
  if (extra.length || (exchange && !US_EXCHANGES.has(exchange)) || !/^[A-Z][A-Z0-9]{0,9}(?:[.-][A-Z])?$/.test(ticker)) {
    throw new Error('invalid_private_stock_symbol');
  }
  return ticker.replace(/-([A-Z])$/, '.$1');
}

function readCandles(data) {
  if (data?.s === 'no_data') return [];
  if (data?.s !== 'ok' || !Array.isArray(data.t) || !Array.isArray(data.c) || data.t.length !== data.c.length || data.t.length > 366) {
    throw new Error('invalid_private_stock_data');
  }
  const points = new Map();
  data.t.forEach((seconds, index) => {
    const price = data.c[index];
    if (!Number.isSafeInteger(seconds) || seconds <= 0 || seconds * 1000 > Date.now() || !Number.isFinite(price) || price <= 0) return;
    const date = new Date(seconds * 1000).toISOString().slice(0, 10);
    points.set(date, { date, price });
  });
  if (data.t.length && !points.size) throw new Error('invalid_private_stock_data');
  return [...points.values()].sort((a, b) => a.date.localeCompare(b.date));
}

export function isPrivateStockKey(value) {
  return typeof value === 'string' && /^[\x21-\x7e]{8,512}$/.test(value);
}

// Each feed belongs to one screen session. The key and its results stay in memory on this device.
export function createPrivateStockFeed(key) {
  if (!supportsPrivateStockFeed() || !isPrivateStockKey(key)) throw new Error('private_stock_connection_unavailable');
  const entries = new Map();
  const pending = new Map();
  let retryAfter = 0;

  async function candles(symbol, range, force) {
    const ticker = marketSymbol(symbol);
    const requestKey = ticker + ':' + range;
    const cached = entries.get(requestKey);
    if (!force && cached && Date.now() - Date.parse(cached.fetchedAt) < 15 * 60 * 1000) return cached;
    if (pending.has(requestKey)) return pending.get(requestKey);
    if (Date.now() < retryAfter) throw new Error('private_stock_rate_limit');
    const url = new URL(ROOT + ticker + '/');
    url.searchParams.set('mode', 'historical');
    url.searchParams.set('adjustdividends', 'false');
    if (!range) url.searchParams.set('countback', '2');
    else url.searchParams.set('from', new Date(Date.now() - (range - 1) * DAY).toISOString().slice(0, 10));
    const task = Promise.resolve().then(() => CapacitorHttp.get({
      url: url.href,
      headers: { Accept: 'application/json', Authorization: 'Bearer ' + key, 'User-Agent': 'MOVO/1.0' },
      responseType: 'json', disableRedirects: true, connectTimeout: 8000, readTimeout: 8000,
    })).catch(() => { throw new Error('private_stock_unavailable'); }).then(({ status, data }) => {
      if (status === 401) throw new Error('private_stock_key_rejected');
      if (status === 402 || status === 403) throw new Error('private_stock_access_restricted');
      if (status === 429) {
        retryAfter = Date.now() + 60_000;
        throw new Error('private_stock_rate_limit');
      }
      if (status < 200 || status >= 300) throw new Error('private_stock_unavailable');
      const result = { points: readCandles(data), provider: 'Market Data', fetchedAt: new Date().toISOString(), delayed: true };
      entries.delete(requestKey);
      entries.set(requestKey, result);
      if (entries.size > 60) entries.delete(entries.keys().next().value);
      return result;
    }).finally(() => pending.delete(requestKey));
    pending.set(requestKey, task);
    return task;
  }

  return {
    async loadStockQuote(symbol, { force } = {}) {
      const { points, ...data } = await candles(symbol, 0, force);
      const latest = points.at(-1);
      if (!latest) throw new Error('private_stock_no_data');
      const prev = points.at(-2)?.price;
      return { ...data, quote: {
        symbol, currency: 'USD', price: latest.price, timestamp: latest.date,
        changePercent: prev ? (latest.price / prev - 1) * 100 : null,
      } };
    },
    loadStockHistory(symbol, range = 90, { force } = {}) {
      return candles(symbol, Math.min(365, Math.max(2, Math.trunc(Number(range) || 90))), force);
    },
  };
}
