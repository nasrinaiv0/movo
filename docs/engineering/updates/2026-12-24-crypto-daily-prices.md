# Crypto prices from a free public list

24 December 2026 · Claude · `feat/crypto-public-prices-20261224` · base `ff6815ac`

## Why the Crypto market was empty

`/api/crypto` answered 503 on purpose. The plans behind the CoinBeacon, Binance and CoinPaprika keys do not clearly allow showing prices in an app that charges for subscriptions, and nobody has confirmed those rights. The owner asked on 24 December for free public data, live.

## The source

[fawazahmed0/exchange-api](https://github.com/fawazahmed0/exchange-api) publishes one file a day with the value of 340 currencies and coins. Its authors dedicate it to the public domain with [CC0 1.0](https://github.com/fawazahmed0/exchange-api/blob/main/LICENSE), which allows commercial use without credit. MOVO names it anyway, as "Currency API". It is a community project. It does not say where each price comes from and promises no uptime.

CoinGecko's free plan, CoinPaprika, Coinbase and Kraken were ruled out by their terms.

## What changed

- `api/lib/dailyCryptoPrices.js` reads the newest file, from jsDelivr first and from the project's own mirror when that fails. A file is accepted only when it carries the day that was asked for.
- `/api/crypto` uses it unless CoinBeacon has both its key and `MOVO_COINBEACON_DISPLAY_APPROVED=true`. That path and its Binance fallback are unchanged. The unapproved keys are never used, and a test checks it.
- 60 coins, each matched by price with CoinPaprika's public ticker on 24 December before it was added. The list's own names are unreliable.
- The 24 hour change comes from the day right before. When that day is missing, the screen shows a dash.
- Charts use one point a day up to a month, one in three days up to 90 days and one a week for a year.
- The screen leaves out rank, market cap, volume and supply, which the list does not have. It says "Updated once a day" and shows a date without a time.
- Prices from 1,000 show two decimals, from 1 up to four, and smaller ones keep the digits that matter.
- Logos come from the coins' own sites, checked by eye, with the trademark notice. XRP, Cardano, Aave and Arweave have black marks, shown white in the dark theme. Pepe and Axie Infinity show letters because their icons are cartoon characters.
- "Add holding" was white on a light screen and is now in the accent colour. Long prices move to their own line on narrow screens with the largest text.

Requests go from MOVO's server and carry a date, nothing about the person. No database change, no new key, no new permission.

## Limits

- One price a day, published around 06:00 UTC. Price alerts compare against that daily price.
- Prices were within about 5% of CoinPaprika's live price on 24 December. The largest gap was VeChain at 5.4%.
- One day is missing in the last year (3 December). With a single day to draw, the 24H chart says that no historical prices are available.
- Phones with an earlier build and open tabs receive the new prices too. The code of iPhone build 28 and Google Play build 226 was run against the real answers: list, detail, chart and portfolio work. Their labels still say "Auto-refresh · 3 min" and show a dash for rank and market cap until the next store build.
- Every coin saved in a synced watchlist, holding or alert has a price in the new list (71 of 71, counted without reading whose they are). A coin saved only on a device under another provider's name would show no price.
- When the newest file is more than three days old, the endpoint answers 502 and the screen says prices are unavailable.

## Checks

- A year of monthly files shows no coin changing identity, and 44 daily files show no one-day glitch.
- Both addresses answered from a Vercel sandbox in Virginia: today's file in 0.2 seconds, and a year of weekly files together in 0.4 seconds.
- The built app was photographed with the real files through the real endpoint, at 430 and 320 px, in light, dark and Arabic with the largest text. No page is wider than the screen.
- `scripts/ui-qa/market-quotes.cjs` passes its 40 measurements. It first had to be told which of two tiles with the same colour is Stocks.
- Test counts for the final commit are in the pull request.

## Rollback

Revert the merge, or promote the previous production deployment. The Crypto market goes back to "prices unavailable". Saved coins are not rewritten by this change, so they stay as they are.
