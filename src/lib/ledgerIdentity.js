// React can receive a local save after recovery already projected that same
// UUID. Identity is the ledger row ID, never a merchant, amount, or date.
export function addLedgerRows(current, added, append = false) {
  const known = new Set(current.map(row => row.id));
  const fresh = added.filter(row => {
    if (known.has(row.id)) return false;
    known.add(row.id);
    return true;
  });
  if (!fresh.length) return current;
  return append ? [...current, ...fresh] : [...fresh, ...current];
}

// Only repair byte-equivalent duplicate data with the same stable ID. A
// conflicting second copy must stay recoverable and cannot certify a balance.
export function verifiedLedgerRows(rows) {
  const seen = new Map(), unique = [];
  for (const row of rows) {
    const id = row?.id;
    if (!id) { unique.push(row); continue; }
    if (!seen.has(id)) {
      seen.set(id, row);
      unique.push(row);
    } else if (JSON.stringify(seen.get(id)) !== JSON.stringify(row)) {
      throw Error('financial_workspace_divergent_rows');
    }
  }
  return unique.length === rows.length ? rows : unique;
}
