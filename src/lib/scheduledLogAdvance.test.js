const calls = [];
let updateResult = { data: null, error: null };
let existing;
const chain = table => {
  const record = { table, ops: [] };
  calls.push(record);
  const api = {
    select: () => api, in: () => api, order: () => api, limit: () => api,
    update: values => { record.ops.push(['update', values]); return api; },
    eq: (column, value) => { record.ops.push(['eq', column, value]); return api; },
    maybeSingle: async () => (record.ops.some(op => op[0] === 'update') ? updateResult : { data: existing, error: null }),
    single: async () => { throw new Error('single() must not be used for the advance'); },
  };
  return api;
};
jest.mock('./supabaseClient', () => ({ supabase: { from: table => chain(table) } }));
jest.mock('./financeRepository', () => ({ createTransaction: async () => ({ id: 'tx-1' }) }));
// eslint-disable-next-line import/first
import { logScheduledTransaction } from './scheduledTransactions';

const item = { id: 's-1', user_id: 'u-1', account_id: 'a-1', transaction_type: 'expense', amount: 10, currency: 'PHP', title: 'Rent', frequency: 'monthly', scheduled_for: '2026-12-01' };

beforeEach(() => { calls.length = 0; existing = { id: 'tx-1' }; updateResult = { data: null, error: null }; });

test('repairs a legacy log only while the account is still on its occurrence', async () => {
  updateResult = { data: { id: 's-1' }, error: null };
  await expect(logScheduledTransaction(item)).resolves.toEqual({ id: 'tx-1' });
  const advance = calls.find(c => c.table === 'scheduled_transactions');
  expect(advance.ops).toContainEqual(['eq', 'scheduled_for', '2026-12-01']);
  expect(advance.ops).toContainEqual(['eq', 'status', 'scheduled']);
  expect(advance.ops).toContainEqual(['eq', 'user_id', item.user_id]);
  expect(advance.ops.find(op => op[0] === 'update')[1].scheduled_for).toBe('2027-01-01');
});

test('a schedule that already moved on is not rewound and the log stands', async () => {
  updateResult = { data: null, error: null };
  await expect(logScheduledTransaction(item)).resolves.toEqual({ id: 'tx-1' });
});

test('a failed advance is still reported', async () => {
  updateResult = { data: null, error: new Error('network') };
  await expect(logScheduledTransaction(item)).rejects.toThrow('network');
});

test('a fresh confirmation never issues a separate schedule advance', async () => {
  existing = null;
  await expect(logScheduledTransaction(item)).resolves.toEqual({ id: 'tx-1' });
  expect(calls.map(call => call.table)).toEqual(['transactions']);
});
