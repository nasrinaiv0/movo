'use strict';
/*
 * Free crypto reference prices: one file a day from github.com/fawazahmed0/exchange-api, which its authors dedicate
 * to the public domain (CC0 1.0). A file holds the units of every currency per 1 US dollar for one UTC day. It has no
 * market totals, supply or rank, so those stay null. Requests name a day and nothing about the person.
 */
const PROVIDER = 'Currency API';
const DAY_MS = 86400000;
const TIMEOUT_MS = 4000;
/** A new file appears around 06:00 UTC. Older than this is too old to call a current price. */
const MAX_AGE_DAYS = 3;

/*
 * The coins shown, in this order. The list's own names are unreliable (it calls POL "Proof Of Liquidity"), so each
 * ticker was matched by price with an independent source on 2026-12-24 before it was added. Ids follow the rule in
 * api/crypto.js: saved watchlists and holdings refer to them, so a name here must not change.
 */
const COINS = [
  ['BTC', 'Bitcoin'], ['ETH', 'Ethereum'], ['USDT', 'Tether'], ['BNB', 'BNB'], ['XRP', 'XRP'], ['USDC', 'USDC'],
  ['SOL', 'Solana'], ['TRX', 'TRON'], ['DOGE', 'Dogecoin'], ['ADA', 'Cardano'], ['LINK', 'Chainlink'],
  ['XLM', 'Stellar'], ['BCH', 'Bitcoin Cash'], ['LTC', 'Litecoin'], ['AVAX', 'Avalanche'], ['SUI', 'Sui'],
  ['HBAR', 'Hedera'], ['SHIB', 'Shiba Inu'], ['DOT', 'Polkadot'], ['UNI', 'Uniswap'], ['NEAR', 'NEAR Protocol'],
  ['ZEC', 'Zcash'], ['XMR', 'Monero'], ['DAI', 'Dai'], ['PEPE', 'Pepe'], ['AAVE', 'Aave'], ['POL', 'Polygon'],
  ['APT', 'Aptos'], ['ICP', 'Internet Computer'], ['ETC', 'Ethereum Classic'], ['ARB', 'Arbitrum'],
  ['OP', 'Optimism'], ['ATOM', 'Cosmos'], ['ALGO', 'Algorand'], ['FIL', 'Filecoin'], ['VET', 'VeChain'],
  ['KAS', 'Kaspa'], ['QNT', 'Quant'], ['INJ', 'Injective'], ['STX', 'Stacks'], ['CRO', 'Cronos'], ['OKB', 'OKB'],
  ['LEO', 'LEO Token'], ['XTZ', 'Tezos'], ['CRV', 'Curve DAO'], ['LDO', 'Lido DAO'], ['GRT', 'The Graph'],
  ['AR', 'Arweave'], ['THETA', 'Theta Network'], ['NEO', 'Neo'], ['COMP', 'Compound'], ['AXS', 'Axie Infinity'],
  ['MANA', 'Decentraland'], ['BAT', 'Basic Attention Token'], ['CAKE', 'PancakeSwap'], ['DASH', 'Dash'],
  ['BSV', 'Bitcoin SV'], ['RUNE', 'THORChain'], ['PAXG', 'PAX Gold'], ['XAUT', 'Tether Gold'],
].map(([symbol, name]) => ({ symbol, name, id: `${symbol}-${name}`.toLowerCase().replace(/[^a-z0-9]+/g, '-') }));

/** Every currency MOVO offers (CURRENCIES in src/lib/fx.js), plus the two crypto quotes the endpoint accepts. */
const QUOTES = new Set(['PHP', 'USD', 'EUR', 'GBP', 'JPY', 'CNY', 'KRW', 'INR', 'SGD', 'HKD', 'TWD', 'AUD', 'NZD', 'CAD',
  'CHF', 'SEK', 'NOK', 'DKK', 'PLN', 'TRY', 'AED', 'SAR', 'QAR', 'KWD', 'BHD', 'OMR', 'EGP', 'MAD', 'ILS', 'MYR', 'IDR',
  'THB', 'VND', 'PKR', 'BDT', 'MXN', 'BRL', 'ARS', 'ZAR', 'NGN', 'BTC', 'ETH']);
const NEEDED = new Set([...QUOTES, ...COINS.map((coin) => coin.symbol)]);

const dayBefore = (day, count) => new Date(Date.parse(day) - count * DAY_MS).toISOString().slice(0, 10);

/** jsDelivr serves the npm package, whose versions are unpadded dates; the project's own mirror takes the date. */
function addresses(day) {
  const version = day.split('-').map(Number).join('.');
  return [
    `https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@${version}/v1/currencies/usd.min.json`,
    `https://${day}.currency-api.pages.dev/v1/currencies/usd.min.json`,
  ];
}

function usableRates(payload, day) {
  if (payload?.date !== day || !payload.usd || typeof payload.usd !== 'object') return null;
  const rates = new Map([['USD', 1]]);
  for (const code of NEEDED) {
    const units = payload.usd[code.toLowerCase()];
    if (typeof units === 'number' && Number.isFinite(units) && units > 0) rates.set(code, units);
  }
  return rates;
}

/** A published day never changes, so a warm function keeps it. A year of charts is well under a megabyte. */
const published = new Map();
async function ratesOn(day) {
  if (published.has(day)) return published.get(day);
  for (const url of addresses(day)) {
    try {
      const response = await fetch(url, { headers: { Accept: 'application/json' }, redirect: 'error', signal: AbortSignal.timeout(TIMEOUT_MS) });
      const rates = response.ok ? usableRates(await response.json(), day) : null;
      if (rates) { published.set(day, rates); return rates; }
    } catch { /* The next address may still answer. */ }
  }
  return null;
}

/** The newest published day and, for the daily change, the day right before it. */
async function newest() {
  const today = new Date(Date.now()).toISOString().slice(0, 10);
  const days = Array.from({ length: MAX_AGE_DAYS + 1 }, (_, back) => dayBefore(today, back));
  const rates = await Promise.all(days.map(ratesOn));
  const index = rates.findIndex(Boolean);
  if (index < 0) throw new Error('crypto_daily_prices_unavailable');
  return { day: days[index], rates: rates[index], previous: rates[index + 1] || null };
}

function priceIn(quote, symbol, rates) {
  const unitsOfQuote = rates?.get(quote);
  const unitsOfCoin = rates?.get(symbol);
  return unitsOfQuote && unitsOfCoin ? unitsOfQuote / unitsOfCoin : null;
}

async function dailyMarkets(quote) {
  const { day, rates, previous } = await newest();
  const coins = COINS.map(({ symbol, name, id }) => {
    const price = priceIn(quote, symbol, rates);
    const before = priceIn(quote, symbol, previous);
    return price === null ? null : {
      id, base: symbol, name, symbol, rank: null, price, marketCap: null, volume24h: null,
      change24h: before === null ? null : (price / before - 1) * 100, circulatingSupply: null, updatedAt: day,
    };
  }).filter(Boolean);
  if (!coins.length) throw new Error('crypto_daily_prices_unavailable');
  return coins;
}

/** Long ranges are sampled (every third day, then weekly) and always end on the newest day. */
async function dailyHistory(id, quote, days) {
  const { symbol } = COINS.find((coin) => coin.id === id);
  const { day } = await newest();
  const step = days <= 31 ? 1 : days <= 92 ? 3 : 7;
  const dates = [];
  for (let back = Math.floor(days / step) * step; back >= 0; back -= step) dates.push(dayBefore(day, back));
  const points = await Promise.all(dates.map(async (date) => ({ date, price: priceIn(quote, symbol, await ratesOn(date)) })));
  return points.filter((point) => point.price !== null);
}

module.exports = { PROVIDER, QUOTES, dailyMarkets, dailyHistory, isDailyCoin: (id) => COINS.some((coin) => coin.id === id) };
