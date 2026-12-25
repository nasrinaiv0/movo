# Stock prices on the website from TradingView

24 December 2026 · Claude · `feat/stock-charts-20261224` · base `939d8a9a`, with [#521](https://github.com/nasrinaiv0/movo/pull/521) merged in

## Why Stocks was empty

`/api/stocks` answers 503 on purpose. The connected providers' plans do not clearly allow showing prices to the public in an app that charges for subscriptions. The owner asked on 24 December to turn stock prices on now with public market data, and added that stocks are "for showing", not for earning.

No free source lets MOVO republish stock prices itself. Exchanges license them. TradingView holds those licences and offers free widgets that websites may embed as long as its credit stays visible.

## What changed

- When MOVO's own price feed is off, the website shows TradingView's price list for the watchlist, and its chart (one day to all years) for one company.
- A row of the person's companies sits above the list. Tapping one opens its chart. Rows inside TradingView's frame cannot open a MOVO page, and nothing is laid over the frame.
- `src/lib/stockChart.js` turns a ticker into a TradingView listing through fixed maps. Text a person types never reaches the address. A company saved from search is looked up in the SEC directory MOVO already uses.
- `src/components/StockPriceFrame.js` draws one sandboxed frame. It is replaced, never re-addressed, so Back works as before. Offline it says so and loads when the connection returns.
- "Prices and charts by TradingView" is a link under every frame, beside TradingView's own mark.
- If MOVO's own feed is switched on later, the frame disappears by itself.
- Tickers read left to right in Arabic: 2222.SR, not SR.2222.
- The stock detail page used a narrow column on wide screens. It now uses the full width.

## Only on the website

The iPhone and Android apps show what they showed before. TradingView's general terms restrict commercial use, and whether its widget grant covers an app wrapper is not written anywhere. The apps wait for its written answer. The three `*_DISPLAY_APPROVED` switches stay off.

## Privacy and security

- TradingView receives what any embedded page receives: IP address, browser details, the site's origin, the language and theme, and the companies shown. It gets no account, name, balance or record.
- Its code runs only inside its own frame. The security policy adds `https://www.tradingview-widget.com` to `frame-src` and nothing else. No TradingView script loads on MOVO's page; a test checks it.
- Privacy Policy section 11 names TradingView. The effective date is 25 December 2026, the day it goes live, so everyone accepts again.
- No database change, no new key, no new permission.

## Limits

- Prices are delayed or end of day, marked D or E by TradingView.
- 99 of 102 ranked listings that MOVO maps showed a price on 24 December. The three in Hong Kong did not, so they were removed. Korea, Saudi Arabia, Abu Dhabi and the Philippines are not covered. Those companies say that no quote is available. SpaceX says "Not publicly listed".
- A company the directory lists as NYSE but that trades on NYSE American can show an empty row.
- Filipino and Hindi use TradingView's English.
- Ad or tracker blockers can hide the frame. The credit link still opens the same prices on TradingView.

## Checks

- The built site was opened with the real frame under the headers in `vercel.json`, in light, dark and Arabic with the largest text, at 320, 390 and 1280 px. Prices appeared, no page was wider than the screen, no security-policy message was logged, and one Back returned to the list.
- `scripts/ui-qa/market-quotes.cjs` passes its 58 measurements. It now includes this mode with a blank stand-in for the frame. It once measured a page on the first frame of its entrance, 17 px to the side, and reported the Back button outside a 320 px screen. It now waits until every entrance has ended.
- Test counts for the final commit are in the pull request.

## Rollback

Revert the merge, or promote the previous production deployment. Since 25 December the merge also holds the [pill glide and toggle squash](2026-12-24-pill-glide-toggle-squash.md), so both go back together. Stocks goes back to "prices unavailable". Watchlists are not rewritten.
