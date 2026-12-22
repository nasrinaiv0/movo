/*
 * Lists every interface string that needs a translation.
 * Collects tr()/rich() keys plus human-readable literals from data lists that are translated where shown.
 * Usage: node scripts/i18n-extract.js > keys.json   (or require('./i18n-extract').extract())
 */
const fs = require('fs'); const path = require('path');
const parser = require('@babel/parser');
const SRC = path.join(__dirname, '..', 'src');
const walkDir = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? (e.name === 'i18n' ? [] : walkDir(path.join(d, e.name))) : [path.join(d, e.name)]));
const files = walkDir(SRC).filter(f => /\.js$/.test(f) && !/\.test\.js$|setupTests|reportWebVitals|wallpapers\.js|Dashboard\.js/.test(f));
const NON_UI_CALLS = /^(field|localStorage|sessionStorage|document|window|console|setSheet|setPref|setView|go|openLegal|querySelector|querySelectorAll|closest|matchMedia|addEventListener|removeEventListener|fetch|require|createElement|setAttribute|getItem|setItem|removeItem|toLocaleDateString|toLocaleTimeString|toLocaleString|test|replace|match|split|startsWith|endsWith|includes|indexOf|join|padStart|DateTimeFormat|NumberFormat|DisplayNames|URLSearchParams|setFilter|setWalletFilter|setTxFilter|setNFilter|setRange|setTab|setMode|setGenre|setWv|from|select|eq|order|insert|update|upsert|delete|limit|gte|lt|toDataURL|toBlob|createWorker|getUserMedia|setPointerCapture|animate|h|toFixed|scrollTo|scrollIntoView|focus|get|has|set|setNow|onPick|setPhase|setPendingLog|notifyLocal|onChange|setForm|setDraft)$/;
const DATA_FILES = /(screens|components)\/|lib\/(format|stickers|autoLog|ocr|csvImport|demoData)\.js|App\.js/;
const human = (s) => /[A-Za-z]{2}/.test(s) && !/^[a-z0-9_.\-/#:@%]+$/.test(s.trim()) && !/^[A-Z][a-z]+([A-Z][a-z]*)+$/.test(s.trim()) && !/^[A-Z0-9_]+$/.test(s.trim()) && !/^(https?:|mailto:|data:|\/|\.|#|var\(|rgba?\(|[a-z-]+:)/.test(s.trim()) && !/[{}<>=]|=>|\$\{/.test(s) && !/^[a-z]+[A-Z][A-Za-z]*$/.test(s.trim()) && !/^[a-z]{2}-[A-Z]{2}$/.test(s.trim()) && !/^\S+\.\S+$/.test(s.trim());
// Names, brands, sample merchants and internal identifiers that are never translated.
const IGNORE = new Set(['Apple', 'Facebook', 'Google', 'Apple Pay', 'Google Pay', 'GCash', 'Visa', 'Mastercard', 'NasrinAI', 'NasrinAI.com', 'PHP', 'DELETE', 'English',
  'Nasrin Abubakar', 'Metrobank', 'Metrobank Savings', 'BPI Savings', 'GoTyme Bank', 'Asia/Manila', 'xMidYMid slice', 'xMaxYMin slice', 'xMidYMin meet', 'input, textarea, select', 'MOVO App', 'Version 1.0.0',
  // A CSS feature query and the exact authorization token copied into Shortcuts.
  'selector(:has(*))', '[MOVO AUTHORIZATION]',
  'Sample', 'Manual', 'CSV Import', 'Automation', 'Philippines Data Privacy Act of 2012', 'Amex', 'Tonik', 'PESONet',
  // FX copy remains English-first until its reviewed 11-language translation pass is completed.
  // Crypto market and portfolio UI is English-first pending reviewed translations.
  'Crypto sections', 'Market', 'Portfolio', 'Add holding', 'YOUR INVESTMENTS', 'Market-linked', 'Portfolio value', 'Cost basis', 'Unrealized P/L', 'Latest available market reference prices. These are not exchange execution quotes.', 'YOUR POSITIONS', 'Holdings', 'EDIT POSITION', 'NEW POSITION', 'Update holding', 'Add a holding', 'Close holding form', 'Asset', 'Quantity', 'Average buy price', 'Optional', 'Enter the quantity you own and average acquisition price in', 'Leave cost blank if unknown.', 'Save changes', 'Add to portfolio', 'Cost/pricing unavailable', 'Your portfolio starts here', 'Add the crypto you already own. MOVO tracks market value and unrealized performance without mixing it into your cash balance.', 'Add your first holding', 'Market prices must be available before adding a priced asset.', 'Manual holdings only. Stored in MOVO preferences. Portfolio value is excluded from available cash, income and expense totals.', 'Select a cryptocurrency available in the current market.', 'Holding updated.', 'Holding added to your portfolio.', 'Check the quantity and average cost, then try again.', 'Holding removed from portfolio.', 'crypto_holdings', 'invalid_crypto_holding',
  'Add to watchlist', 'Back to market', 'CRYPTO MARKET', 'Crypto market', 'Crypto markets are not configured yet. Add the licensed CoinPaprika API key as the server-only COINPAPRIKA_API_KEY environment variable.', 'Crypto market data is temporarily unavailable. Your watchlist is unchanged.', 'Crypto market data is temporarily rate-limited. Try again later.', 'Historical daily price observations · CoinPaprika', 'Historical prices are not available for this period on the configured provider plan.', 'Last provider update:', 'Loading crypto market…', 'Loading historical prices…', 'Market cap', 'Market discovery', 'Market data by CoinPaprika', 'Market overview', 'Market rank', 'Market cap', 'No cryptocurrencies match your search.', 'PRICE HISTORY', 'Prices are delayed reference data, not live exchange quotes.', 'Prices may be delayed; they are not executable trading quotes.', 'QUOTE CURRENCY', 'Remove from watchlist', 'Search cryptocurrencies', 'Search name or symbol', 'Top cryptocurrencies', 'YOUR ASSETS', 'Watchlist', 'crypto_provider_not_configured', 'crypto_provider_rate_limited', 'invalid_market_response', 'invalid_coin_response', 'crypto_request_failed', 'crypto_provider_unavailable', 'coin_not_found', 'invalid_coin_id', 'origin_not_allowed', 'method_not_allowed',
  '24h change', '24h volume', '24H', '1D', '1Y', '7D', '30D', '90D', '100 assets', 'assets', 'saved', 'Unknown', 'Back to market', 'Star a coin to keep it here.', 'Historical price chart', 'Circulating supply', 'Top cryptocurrencies', 'Market data by CoinPaprika', 'Market data updates are subject to provider refresh intervals and plan limits. MOVO does not trade or custody cryptocurrency.',
  'Explore cryptocurrency prices and watchlist','Alert direction', 'Pause', 'Enable', 'Price alerts', 'Rises above', 'Falls below', 'Target price', 'Target in {quote}', 'Add alert', 'Enable device notifications', 'Above', 'Below', 'Paused', 'Active', 'Last triggered', 'Waiting for price crossing', 'No price alerts for', 'Enter a valid price greater than zero.', 'Price alert saved for', 'Device notifications enabled.', 'Notifications are not supported on this device.', 'Notification permission was not granted. Alerts will only appear inside MOVO while it is open.', 'Open MOVO and enable notifications for device alerts.', 'PRICE MONITOR',  'Market data is temporarily rate-limited. Try again later.', 'Market refresh failed. Showing the last available prices.', 'Price', 'Refresh crypto markets', 'Showing cached market data. The provider could not be refreshed.', 'Sort cryptocurrency market', '1M', '1W', '1Y', '3M', 'AUD:PHP', 'Add pair', 'Amount to convert', 'CURRENCY CONVERTER', 'Choose two different currencies to view historical rates.', 'Choose two different currencies.', 'Convert currencies and track reference rates', 'Could not reach the exchange-rate provider. Your saved rates are unchanged.', 'Could not refresh exchange rates. Showing the last saved rates.', 'Currency converter', 'Currency pair added.', 'EUR:PHP', 'Enter a valid amount of zero or more.', 'Exchange rates', 'Exchange rates refreshed.', 'Find a currency by name or code', 'From currency', 'GBP:PHP', 'HISTORICAL REFERENCE RATES', 'Historical daily reference data: Frankfurter. Non-business days may have no observation.', 'Historical rate range', 'Historical rates are not available for this currency pair right now.', 'Indicative estimates · not live', 'JPY:PHP', 'Latest provider reference rate', 'Loading historical rates…', 'MOVO checks for newer data when you open this screen and periodically while it is open. The free reference feed is not a tick-by-tick market quote.', 'No historical observations for this period.', 'No matching currency pairs. Add a pair using the converter above.', 'No provider update yet', 'Not available', 'Provider data may be stale', 'Rate source & update time', 'Rate unavailable', 'Reference rates are indicative and may differ from the rate offered by your bank, card network or money-transfer provider.', 'Refresh exchange rates', 'Remove {pair}', 'SGD:PHP', 'Search available currencies', 'Search currencies or codes', 'Search tracked currency pairs', 'Showing the latest available rates.', 'Source: ExchangeRate-API reference rates. Last provider update: {date}.', 'Swap', 'Swap currencies', 'This pair is already in your list.', 'To currency', 'Tracked pairs', 'USD:PHP', 'YOUR CURRENCY WATCHLIST', 'You receive', 'You send', 'per 1 {code}', '{from} to {to}', '{from} to {to} historical exchange rate chart']);

function extract() {
const keys = new Set();
for (const f of files) {
  const isDemo = /lib\/demoData\.js$/.test(f.replace(/\\/g, '/'));
  const code = fs.readFileSync(f, 'utf8');
  const ast = parser.parse(code, { sourceType: 'module', plugins: ['jsx'] });
  const isData = DATA_FILES.test(f.replace(/\\/g, '/'));
  const visit = (node, stack) => {
    if (!node || typeof node.type !== 'string') return;
    const parent = stack[stack.length - 1];
    if (node.type === 'CallExpression' && ['tr', 't', 'rich'].includes(node.callee.name) && node.arguments[0]?.type === 'StringLiteral' && /lib\/i18n|tr\b/.test(code)) {
      if (node.callee.name !== 't' || /lib\/(format|i18n)\.js$/.test(f) || /import \{ t \}/.test(code)) keys.add(node.arguments[0].value);
    }
    if (isDemo && node.type === 'StringLiteral' && parent?.type === 'ObjectProperty' && parent.value === node && ['title', 'body'].includes(parent.key.name)) keys.add(node.value);
    if (isData && !isDemo && node.type === 'StringLiteral' && human(node.value)) {
      const inImport = stack.some(n => n.type === 'ImportDeclaration' || n.type === 'ExportAllDeclaration');
      const isKey = parent && parent.type === 'ObjectProperty' && parent.key === node;
      const attr = [...stack].reverse().find(n => n.type === 'JSXAttribute');
      const badAttr = attr && /^(className|key|type|role|id|htmlFor|name|value|href|src|accept|style|rel|target|inputMode|autoComplete|pattern|d|viewBox|transform|patternTransform|gradientTransform)$/.test(attr.name.name);
      const call = [...stack].reverse().find(n => n.type === 'CallExpression' || n.type === 'OptionalCallExpression');
      const callee = call && (call.callee.name || call.callee.property?.name);
      const badCall = call && NON_UI_CALLS.test(callee || '') && !(['tr', 'rich'].includes(callee));
      const binary = parent && (parent.type === 'BinaryExpression' || parent.type === 'SwitchCase');
      if (!inImport && !isKey && !badAttr && !badCall && !binary) keys.add(node.value);
    }
    stack.push(node);
    for (const k of Object.keys(node)) { if (k === 'loc' || k === 'extra') continue; const v = node[k]; if (Array.isArray(v)) v.forEach(c => visit(c, stack)); else if (v && typeof v.type === 'string') visit(v, stack); }
    stack.pop();
  };
  visit(ast.program, []);
}
return [...keys].filter(k => k.trim() && !/^support@/.test(k) && !IGNORE.has(k)).sort();
}

module.exports = { extract };
if (require.main === module) process.stdout.write(JSON.stringify(extract(), null, 1));
