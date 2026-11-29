const SEC_URL = 'https://www.sec.gov/files/company_tickers_exchange.json';
const MAX_AGE = 24 * 60 * 60 * 1000;
let directory;
let pending;
let retryAfter = 0;

async function loadDirectory() {
  if (directory && Date.now() - directory.at < MAX_AGE) return directory;
  if (pending) return pending;
  if (Date.now() < retryAfter) {
    if (directory) return directory;
    throw new Error('stock_directory_unavailable');
  }
  pending = Promise.resolve().then(async () => {
    try {
      const response = await fetch(SEC_URL, {
        headers: { Accept: 'application/json', 'User-Agent': 'MOVO (support@nasrinai.com)' },
        signal: AbortSignal.timeout(8000),
        redirect: 'error',
      });
      if (!response.ok) throw new Error('stock_directory_unavailable');
      const { fields, data } = await response.json();
      if (!Array.isArray(fields) || !Array.isArray(data) || data.length > 30000) throw new Error('stock_directory_invalid');
      const [symbolIndex, nameIndex, exchangeIndex] = ['ticker', 'name', 'exchange'].map(key => fields.indexOf(key));
      if ([symbolIndex, nameIndex, exchangeIndex].includes(-1)) throw new Error('stock_directory_invalid');
      const rows = [];
      const symbols = new Set();
      for (const row of data) {
        if (!Array.isArray(row)) continue;
        const symbol = typeof row[symbolIndex] === 'string' ? row[symbolIndex].trim().toUpperCase() : '';
        const name = typeof row[nameIndex] === 'string' ? row[nameIndex].trim() : '';
        if (!/^[A-Z0-9][A-Z0-9.-]{0,24}$/.test(symbol) || !name || symbols.has(symbol)) continue;
        symbols.add(symbol);
        const exchange = typeof row[exchangeIndex] === 'string' ? row[exchangeIndex].trim().slice(0, 40) : '';
        rows.push({ id: symbol, symbol, name: name.slice(0, 160), exchange });
      }
      if (!rows.length) throw new Error('stock_directory_invalid');
      directory = { rows, at: Date.now() };
      return directory;
    } catch {
      retryAfter = Date.now() + 60_000;
      if (directory) return directory;
      throw new Error('stock_directory_unavailable');
    } finally {
      pending = undefined;
    }
  });
  return pending;
}

async function searchStockDirectory(query) {
  const { rows, at } = await loadDirectory();
  const ticker = query.toUpperCase();
  const name = query.toLowerCase();
  const matches = [];
  for (const row of rows) {
    const rank = row.symbol === ticker ? 0 : row.symbol.startsWith(ticker) ? 1
      : row.name.toLowerCase().startsWith(name) ? 2 : row.name.toLowerCase().includes(name) ? 3 : -1;
    if (rank >= 0) matches.push({ row, rank });
  }
  matches.sort((a, b) => a.rank - b.rank || a.row.symbol.localeCompare(b.row.symbol));
  return {
    results: matches.slice(0, 20).map(({ row }) => row),
    provider: 'SEC EDGAR',
    fetchedAt: new Date(at).toISOString(),
  };
}

module.exports = { searchStockDirectory };
