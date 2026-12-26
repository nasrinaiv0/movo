/**
 * Read in a deterministic order, including a unique tie-breaker. PostgREST
 * may cap a response below the requested range. Advance by what arrived,
 * validate counted queries, and never certify a mixed or partial ledger.
 */
export async function fetchAllRows(queryFactory, { pageSize = 500 } = {}) {
  if (typeof queryFactory !== 'function') throw new TypeError('A query factory is required.');
  if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 1000) throw new RangeError('Invalid page size.');
  const result = [], ids = new Set();
  const changed = () => Object.assign(Error('Financial records changed during pagination.'), { retryable: true });
  let total;
  for (;;) {
    const offset = result.length;
    if (offset > Number.MAX_SAFE_INTEGER - pageSize) throw new Error('Ledger is too large to page safely.');
    const { data, error, count } = await queryFactory().range(offset, offset + pageSize - 1);
    if (error) throw error;
    if (!Array.isArray(data) || data.length > pageSize) throw new Error('Invalid ledger page received.');
    if (count != null) {
      if (!Number.isSafeInteger(count) || count < 0 || (total !== undefined && count !== total)) throw changed();
      total = count;
    }
    for (const row of data) {
      if (row?.id == null) continue;
      if (ids.has(row.id)) throw changed();
      ids.add(row.id);
    }
    result.push(...data);
    if (total === undefined) {
      if (data.length < pageSize) return result;
    } else {
      if (result.length === total) return result;
      if (!data.length || result.length > total) throw changed();
    }
  }
}
