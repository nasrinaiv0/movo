import { useEffect, useState } from 'react';
import { searchStocks } from './stocks';
import { chartSymbol } from './stockChart';

const LOOKUPS = 20;
/** Exchanges found for companies added from search, kept while MOVO is open. '' means the directory does not list it. */
const exchanges = new Map();

/** Finds the chart listing of each saved company. Only the company symbol is looked up, in MOVO's own directory. */
export function useStockListings(symbols, enabled) {
  const [settled, setSettled] = useState('');
  const unknown = enabled ? symbols.filter(symbol => !chartSymbol(symbol) && chartSymbol(symbol, 'NYSE') && !exchanges.has(symbol)).slice(0, LOOKUPS) : [];
  const key = unknown.join('|');
  useEffect(() => {
    if (!key) return undefined;
    let live = true;
    Promise.all(key.split('|').map(symbol => searchStocks(symbol)
      .then(rows => exchanges.set(symbol, rows.find(row => row.symbol === symbol)?.exchange || ''))
      .catch(() => {}))) // Looked up again on the next visit.
      .then(() => { if (live) setSettled(key); });
    return () => { live = false; };
  }, [key]);
  return { listingOf: (symbol, exchange) => chartSymbol(symbol, exchange || exchanges.get(symbol)), pending: key !== '' && settled !== key };
}
