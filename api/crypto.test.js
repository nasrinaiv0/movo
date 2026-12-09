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

test('requires a server-side CoinBeacon key and never calls upstream without it', async () => {
  delete process.env.COINBEACON_API_KEY;
  process.env.NODE_ENV = 'production';
  global.fetch = jest.fn();
  const res = response();
  await handler(request({ action: 'markets', quote: 'PHP' }), res);
  expect(res.statusCode).toBe(503);
  expect(JSON.parse(res.body).error).toBe('crypto_provider_not_configured');
  expect(global.fetch).not.toHaveBeenCalled();
});

test('a key alone cannot enable market quotes, detail or charts', async () => {
  process.env.COINBEACON_API_KEY = 'test-server-secret';
  delete process.env.MOVO_COINBEACON_DISPLAY_APPROVED;
  process.env.MOVO_BINANCE_DISPLAY_APPROVED = 'true';
  global.fetch = jest.fn().mockRejectedValue(new Error('unexpected provider call'));
  for (const action of ['markets', 'coin', 'history']) {
    const res = response();
    await handler(request({ action, id: 'eth-ethereum', quote: 'USD' }), res);
    expect(res.statusCode).toBe(503);
    expect(res.headers['Cache-Control']).toBe('no-store');
    expect(JSON.parse(res.body).error).toBe('crypto_provider_not_configured');
    expect(res.body).not.toMatch(/COINBEACON_API_KEY|test-server-secret/);
  }
  expect(global.fetch).not.toHaveBeenCalled();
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
