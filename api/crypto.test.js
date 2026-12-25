/** @jest-environment node */
const handler = require('./crypto');

function response() {
  return {
    headers: {}, statusCode: 200, body: null,
    setHeader(name, value) { this.headers[name] = value; return this; },
    status(code) { this.statusCode = code; return this; },
    end(body) { this.body = body; return this; }
  };
}
function request(query = {}) { return { method: 'GET', query, headers: {} }; }
function ok(payload) { return { ok: true, json: async () => payload }; }
const originalKey = process.env.COINBEACON_API_KEY;
const originalNodeEnv = process.env.NODE_ENV;
const originalCoinBeaconApproval = process.env.MOVO_COINBEACON_DISPLAY_APPROVED;
const originalBinanceApproval = process.env.MOVO_BINANCE_DISPLAY_APPROVED;
const originalFetch = global.fetch;
beforeEach(() => {
  process.env.MOVO_COINBEACON_DISPLAY_APPROVED = 'true';
  delete process.env.MOVO_BINANCE_DISPLAY_APPROVED;
});
afterEach(() => {
  if (originalKey === undefined) delete process.env.COINBEACON_API_KEY;
  else process.env.COINBEACON_API_KEY = originalKey;
  if (originalCoinBeaconApproval === undefined) delete process.env.MOVO_COINBEACON_DISPLAY_APPROVED;
  else process.env.MOVO_COINBEACON_DISPLAY_APPROVED = originalCoinBeaconApproval;
  if (originalBinanceApproval === undefined) delete process.env.MOVO_BINANCE_DISPLAY_APPROVED;
  else process.env.MOVO_BINANCE_DISPLAY_APPROVED = originalBinanceApproval;
  process.env.NODE_ENV = originalNodeEnv;
  global.fetch = originalFetch;
  jest.restoreAllMocks();
});

/* The free daily list: one small file per day, units of each currency per 1 US dollar. */
const DAY_FILE = /^https:\/\/(?:cdn\.jsdelivr\.net\/npm\/@fawazahmed0\/currency-api@(\d+)\.(\d+)\.(\d+)|(\d{4}-\d{2}-\d{2})\.currency-api\.pages\.dev)\/v1\/currencies\/usd\.min\.json$/;
function dayOf(url) {
  const match = DAY_FILE.exec(url);
  if (!match) return null;
  return match[4] || [match[1], match[2].padStart(2, '0'), match[3].padStart(2, '0')].join('-');
}
/** Answers every daily file from `days`; anything else, including CoinBeacon and Binance, is an unexpected call. */
function dailyFiles(days, broken = () => false) {
  return jest.fn(async (url) => {
    const day = dayOf(url);
    if (!day) throw new Error('unexpected provider call ' + url);
    if (broken(url) || !days[day]) return { ok: false, status: 404 };
    return ok({ date: day, usd: { usd: 1, ...days[day] } });
  });
}
/** A fresh copy of the endpoint, because day files are kept in memory. */
function freshHandler(now) {
  jest.resetModules();
  jest.spyOn(Date, 'now').mockReturnValue(Date.parse(now));
  return require('./crypto');
}
async function call(fresh, query) {
  const res = response();
  await fresh(request(query), res);
  return { status: res.statusCode, headers: res.headers, text: res.body, body: JSON.parse(res.body) };
}
// Powers of two, so the expected prices are exact.
const TODAY = { php: 64, btc: 1 / 51200, eth: 0.0005, sol: 0.016, pol: 16 };
const YESTERDAY = { php: 64, btc: 1 / 40960, eth: 0.0005, sol: 0.02, pol: 16 };

describe('the free daily price list', () => {
  beforeEach(() => {
    process.env.NODE_ENV = 'production';
    delete process.env.MOVO_COINBEACON_DISPLAY_APPROVED;
  });

  test('neither a key nor approval alone reaches CoinBeacon, and Binance is never called', async () => {
    process.env.MOVO_BINANCE_DISPLAY_APPROVED = 'true';
    for (const [key, approved] of [['test-server-secret', ''], ['', 'true'], ['', '']]) {
      if (key) process.env.COINBEACON_API_KEY = key; else delete process.env.COINBEACON_API_KEY;
      if (approved) process.env.MOVO_COINBEACON_DISPLAY_APPROVED = approved; else delete process.env.MOVO_COINBEACON_DISPLAY_APPROVED;
      const fresh = freshHandler('2026-12-24T12:00:00Z');
      global.fetch = dailyFiles({ '2026-12-24': TODAY, '2026-12-23': YESTERDAY });
      for (const action of ['markets', 'coin', 'history']) {
        const result = await call(fresh, { action, id: 'eth-ethereum', quote: 'USD', days: '1' });
        expect(result.status).toBe(200);
        expect(result.body.provider).toBe('Currency API');
        expect(result.text).not.toMatch(/COINBEACON|test-server-secret/);
      }
      expect(global.fetch.mock.calls.length).toBeGreaterThan(0);
      expect(global.fetch.mock.calls.filter(([url]) => !DAY_FILE.test(url))).toEqual([]);
      expect(JSON.stringify(global.fetch.mock.calls)).not.toContain('test-server-secret');
    }
  });

  test('prices, the change since yesterday and the date come from the files; what the list lacks stays empty', async () => {
    const fresh = freshHandler('2026-12-24T12:00:00Z');
    global.fetch = dailyFiles({ '2026-12-24': TODAY, '2026-12-23': YESTERDAY });
    const { body, headers } = await call(fresh, { action: 'markets', quote: 'PHP' });
    expect(body).toMatchObject({ quote: 'PHP', provider: 'Currency API', interval: 'daily', delayed: true });
    expect(body.coins.map((coin) => coin.id)).toEqual(['btc-bitcoin', 'eth-ethereum', 'sol-solana', 'pol-polygon']);
    expect(body.coins[0].price).toBe(3276800);
    expect(body.coins[0].change24h).toBeCloseTo(25, 8);
    expect(body.coins[1].change24h).toBe(0);
    expect(body.coins[0]).toMatchObject({ symbol: 'BTC', name: 'Bitcoin', updatedAt: '2026-12-24',
      rank: null, marketCap: null, volume24h: null, circulatingSupply: null });
    expect(headers['Cache-Control']).toMatch(/s-maxage=\d+/);
  });

  test('before today is published the last day is shown under its own date', async () => {
    const fresh = freshHandler('2026-12-24T01:00:00Z');
    global.fetch = dailyFiles({ '2026-12-23': YESTERDAY, '2026-12-22': YESTERDAY });
    const { body } = await call(fresh, { action: 'coin', id: 'btc-bitcoin', quote: 'USD' });
    expect(body.coin).toMatchObject({ price: 40960, change24h: 0, updatedAt: '2026-12-23' });
  });

  test('a missing day leaves the daily change unknown, never a two-day change', async () => {
    const fresh = freshHandler('2026-12-24T12:00:00Z');
    global.fetch = dailyFiles({ '2026-12-24': TODAY, '2026-12-22': YESTERDAY });
    const { body } = await call(fresh, { action: 'coin', id: 'btc-bitcoin', quote: 'USD' });
    expect(body.coin).toMatchObject({ price: 51200, change24h: null });
  });

  test('the mirror answers when the first address fails', async () => {
    const fresh = freshHandler('2026-12-24T12:00:00Z');
    global.fetch = dailyFiles({ '2026-12-24': TODAY, '2026-12-23': YESTERDAY }, (url) => url.includes('jsdelivr'));
    const { body } = await call(fresh, { action: 'markets', quote: 'USD' });
    expect(body.coins[0].price).toBe(51200);
  });

  test('prices older than three days are not shown', async () => {
    const fresh = freshHandler('2026-12-24T12:00:00Z');
    global.fetch = dailyFiles({ '2026-12-20': TODAY });
    const result = await call(fresh, { action: 'markets', quote: 'USD' });
    expect(result.status).toBe(502);
    expect(result.body.error).toBe('crypto_provider_unavailable');
    expect(result.headers['Cache-Control']).toBe('no-store');
  });

  test('a file for another day or with unusable numbers is refused', async () => {
    const fresh = freshHandler('2026-12-24T12:00:00Z');
    global.fetch = jest.fn(async () => ok({ date: '2020-01-01', usd: { usd: 1, btc: 1 } }));
    expect((await call(fresh, { action: 'markets', quote: 'USD' })).status).toBe(502);
    global.fetch = dailyFiles({ '2026-12-24': { ...TODAY, eth: 0, sol: 'x' }, '2026-12-23': YESTERDAY });
    const { body } = await call(fresh, { action: 'markets', quote: 'USD' });
    expect(body.coins.map((coin) => coin.symbol)).toEqual(['BTC', 'POL']);
  });

  test('charts end on the newest day, sample long ranges and skip a missing day', async () => {
    const fresh = freshHandler('2026-12-24T12:00:00Z');
    const days = {};
    for (let back = 0; back <= 365; back += 1) {
      days[new Date(Date.parse('2026-12-24T00:00:00Z') - back * 864e5).toISOString().slice(0, 10)] = { php: 64, btc: 1 / (50000 + back) };
    }
    delete days['2026-12-21'];
    global.fetch = dailyFiles(days);
    const chart = async (range) => (await call(fresh, { action: 'history', id: 'btc-bitcoin', quote: 'USD', days: range })).body.points;
    const day = await chart('1');
    expect(day.map((point) => point.date)).toEqual(['2026-12-23', '2026-12-24']);
    expect(day[1].price).toBeCloseTo(50000, 6);
    expect((await chart('7')).map((point) => point.date)).toEqual(['2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20', '2026-12-22', '2026-12-23', '2026-12-24']);
    expect(await chart('30')).toHaveLength(30);
    const year = await chart('365');
    expect(year).toHaveLength(53);
    expect([year[0].date, year[52].date]).toEqual(['2025-12-25', '2026-12-24']);
    // A day is published once, so no file is downloaded twice.
    const urls = global.fetch.mock.calls.map(([url]) => dayOf(url)).filter((date) => date !== '2026-12-21');
    expect(new Set(urls).size).toBe(urls.length);
  });

  test('only a listed coin has a price or a chart', async () => {
    const fresh = freshHandler('2026-12-24T12:00:00Z');
    global.fetch = dailyFiles({ '2026-12-24': TODAY, '2026-12-23': YESTERDAY });
    for (const action of ['coin', 'history']) {
      const result = await call(fresh, { action, id: 'btc-another-coin', quote: 'USD' });
      expect([result.status, result.body.error]).toEqual([404, 'coin_not_found']);
    }
  });

  test('every currency MOVO offers can be the display currency', async () => {
    const source = require('fs').readFileSync(require('path').join(__dirname, '../src/lib/fx.js'), 'utf8');
    const offered = source.match(/export const CURRENCIES = \[([^\]]+)\]/)[1].match(/[A-Z]{3}/g);
    expect(offered.length).toBeGreaterThan(30);
    const fresh = freshHandler('2026-12-24T12:00:00Z');
    const rates = Object.fromEntries(offered.map((code) => [code.toLowerCase(), 2]));
    global.fetch = dailyFiles({ '2026-12-24': { ...TODAY, ...rates }, '2026-12-23': { ...YESTERDAY, ...rates } });
    for (const quote of offered) expect([quote, (await call(fresh, { action: 'markets', quote })).status]).toEqual([quote, 200]);
    expect((await call(fresh, { action: 'markets', quote: 'FAKE' })).status).toBe(400);
  });
});

test('loads CoinBeacon market-cap data, converts USD prices to PHP and keeps key server-side', async () => {
  process.env.COINBEACON_API_KEY = 'test-server-secret';
  global.fetch = jest.fn()
    .mockResolvedValueOnce(ok({ coins: [{
      base: 'BTC', name: 'Bitcoin', symbol: 'BTC', price: 60000, marketCap: 1000000,
      volume24h: 10000, percentChange24h: -2.5, circulatingSupply: 19, rank: 1,
      lastUpdated: '2026-11-04T00:00:00.000Z'
    }] }))
    .mockResolvedValueOnce(ok({ rates: { PHP: 58 } }));
  const res = response();
  await handler(request({ action: 'markets', quote: 'PHP' }), res);
  expect(res.statusCode).toBe(200);
  const body = JSON.parse(res.body);
  expect(body.provider).toBe('CoinBeacon');
  expect(body.coins[0]).toMatchObject({ id: 'btc-bitcoin', price: 3480000, marketCap: 58000000, change24h: -2.5 });
  expect(global.fetch.mock.calls[0][0]).toBe('https://api.coinbeacon.io/public/market-cap?limit=150');
  expect(global.fetch.mock.calls[0][1]).toMatchObject({ headers: { 'X-API-Key': 'test-server-secret' }, redirect: 'error' });
  expect(res.body).not.toContain('test-server-secret');
});

test('falls back to separately approved Binance public tickers when CoinBeacon is unavailable', async () => {
  process.env.COINBEACON_API_KEY = 'test-server-secret';
  process.env.MOVO_BINANCE_DISPLAY_APPROVED = 'true';
  global.fetch = jest.fn()
    .mockResolvedValueOnce({ ok: false, status: 503 })
    .mockResolvedValueOnce(ok([{ symbol: 'BTCUSDT', lastPrice: '60000', quoteVolume: '900000', priceChangePercent: '-1.25', closeTime: 1791072000000 }]))
    .mockResolvedValueOnce(ok({ rates: { PHP: 58 } }));
  const res = response();
  await handler(request({ action: 'markets', quote: 'PHP' }), res);
  const body = JSON.parse(res.body);
  expect(res.statusCode).toBe(200);
  expect(body.provider).toBe('Binance public market data');
  expect(body.coins[0]).toMatchObject({ symbol: 'BTC', price: 3480000, change24h: -1.25, updatedAt: new Date(1791072000000).toISOString() });
});

test('converts Binance fallback market prices to BTC using the BTCUSDT reference price', async () => {
  process.env.COINBEACON_API_KEY = 'test-server-secret';
  process.env.MOVO_BINANCE_DISPLAY_APPROVED = 'true';
  global.fetch = jest.fn()
    .mockResolvedValueOnce({ ok: false, status: 503 })
    .mockResolvedValueOnce(ok([{ symbol: 'ETHUSDT', lastPrice: '3000', quoteVolume: '900000', priceChangePercent: '1.5' }]))
    .mockResolvedValueOnce(ok({ price: '60000' }));
  const res = response();
  await handler(request({ action: 'markets', quote: 'BTC' }), res);
  const body = JSON.parse(res.body);
  expect(res.statusCode).toBe(200);
  expect(body.coins[0].price).toBeCloseTo(0.05, 8);
  expect(body.coins[0].updatedAt).toBeNull();
  expect(global.fetch.mock.calls[2][0]).toContain('/api/v3/ticker/price?symbol=BTCUSDT');
});

test('a CoinBeacon outage never contacts unapproved Binance endpoints', async () => {
  process.env.COINBEACON_API_KEY = 'test-server-secret';
  for (const action of ['markets', 'coin', 'history']) {
    global.fetch = jest.fn().mockResolvedValue({ ok: false, status: 503 });
    const res = response();
    await handler(request({ action, id: 'btc-bitcoin', quote: 'USD' }), res);
    expect(res.statusCode).toBe(502);
    expect(global.fetch).toHaveBeenCalledTimes(1);
    expect(global.fetch.mock.calls[0][0]).toMatch(/^https:\/\/api\.coinbeacon\.io\//);
  }
});

test('BTC chart conversion keeps a CoinBeacon chart on the same approved provider', async () => {
  process.env.COINBEACON_API_KEY = 'test-server-secret';
  global.fetch = jest.fn()
    .mockResolvedValueOnce(ok({ bars: [{ openTime: 1791072000000, close: 3000 }] }))
    .mockResolvedValueOnce(ok({ coins: [{ symbol: 'BTC', price: 60000 }] }));
  const res = response();
  await handler(request({ action: 'history', id: 'eth-ethereum', quote: 'BTC' }), res);
  expect(res.statusCode).toBe(200);
  expect(JSON.parse(res.body)).toMatchObject({ provider: 'CoinBeacon', points: [{ price: 0.05 }] });
  expect(global.fetch.mock.calls.map(([url]) => new URL(url).host)).toEqual(['api.coinbeacon.io', 'api.coinbeacon.io']);
});

test('the separately approved chart fallback uses Binance for candles and conversion', async () => {
  process.env.COINBEACON_API_KEY = 'test-server-secret';
  process.env.MOVO_BINANCE_DISPLAY_APPROVED = 'true';
  global.fetch = jest.fn()
    .mockResolvedValueOnce({ ok: false, status: 503 })
    .mockResolvedValueOnce(ok([[1791072000000, null, null, null, '3000']]))
    .mockResolvedValueOnce(ok({ price: '60000' }));
  const res = response();
  await handler(request({ action: 'history', id: 'eth-ethereum', quote: 'BTC' }), res);
  expect(res.statusCode).toBe(200);
  expect(JSON.parse(res.body)).toMatchObject({ provider: 'Binance public market data', points: [{ price: 0.05 }] });
  expect(global.fetch.mock.calls[2][0]).toContain('/api/v3/ticker/price?symbol=BTCUSDT');
});

test('loads daily candles from CoinBeacon and converts their USD-equivalent USDT prices to PHP', async () => {
  process.env.COINBEACON_API_KEY = 'test-server-secret';
  global.fetch = jest.fn()
    .mockResolvedValueOnce(ok({ bars: [{ openTime: 1791072000000, close: 60000 }] }))
    .mockResolvedValueOnce(ok({ rates: { PHP: 58 } }));
  const res = response();
  await handler(request({ action: 'history', id: 'btc-bitcoin', quote: 'PHP', days: '7' }), res);
  const body = JSON.parse(res.body);
  expect(res.statusCode).toBe(200);
  expect(body.points[0].price).toBe(3480000);
  expect(body.provider).toBe('CoinBeacon');
  expect(global.fetch.mock.calls[0][0]).toContain('/public/ohlcv/binance/BTCUSDT/1d?limit=7');
});

test('rejects invalid actions and quote currencies before provider calls', async () => {
  process.env.COINBEACON_API_KEY = 'test-server-secret';
  global.fetch = jest.fn();
  const invalidAction = response();
  await handler(request({ action: 'unsupported', quote: 'PHP' }), invalidAction);
  expect(invalidAction.statusCode).toBe(400);
  const invalidQuote = response();
  await handler(request({ action: 'markets', quote: 'FAKE' }), invalidQuote);
  expect(invalidQuote.statusCode).toBe(400);
  expect(global.fetch).not.toHaveBeenCalled();
});
