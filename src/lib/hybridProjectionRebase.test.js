/*
 * Regression (owner report, 2026-12-14): transactions logged by the Shortcut / phone automation could not be edited
 * or deleted. Rows whose current cloud revision reached this device through a sync (a device save uploaded by
 * reconciliation, or a row written by the server) kept a missing or stale revision in the IndexedDB record
 * projection, so the revision fence refused every later edit and delete as a concurrent edit.
 */
import 'fake-indexeddb/auto';
import { webcrypto } from 'crypto';
import { TextEncoder } from 'util';
import { supabase } from './supabaseClient';
import { writeHybridFinance } from './hybridFinanceWriter';
import { saveOfflineWorkspace, loadOfflineWorkspace } from './offlineWorkspaceStore';
import { clearHybridOwner, listOwnerSyncOperations, acknowledgeReconciledWorkspace, listLocalFinanceRecords } from './hybridLocalStore';
import { persistHybridLocalRows, recoverHybridWorkspace } from './hybridWorkspaceRecovery';
import { insertOfflineTransaction, updateOfflineTransactionCAS, deleteOfflineTransactionCAS } from './offlineSyncCloudAdapter';
import { reconcileAndCommitOfflineWorkspace } from './offlineSyncTransport';
jest.mock('./supabaseClient', () => ({ supabase: { auth: { getSession: jest.fn() }, rpc: jest.fn() } }));
if (typeof global.structuredClone !== 'function') global.structuredClone = value => JSON.parse(JSON.stringify(value));
Object.defineProperty(globalThis, 'crypto', { value: webcrypto, configurable: true }); globalThis.TextEncoder = TextEncoder;
const OWNER = '123e4567-e89b-42d3-a456-426614174000', A = '123e4567-e89b-42d3-a456-426614174012', T = '123e4567-e89b-42d3-a456-426614174099';
const account = { id: A, user_id: OWNER, name: 'BPI', account_type: 'bank', currency: 'PHP', opening_balance: 100, updated_at: '2026-12-01T00:00:00Z' };
let remote; let tick = 0;
beforeEach(async () => {
  jest.clearAllMocks(); localStorage.clear(); await clearHybridOwner(OWNER);
  remote = { financial_accounts: [account], transactions: [] };
  const base = { financial_accounts: [account], transactions: [] };
  saveOfflineWorkspace(OWNER, { version: 2, owner: OWNER, baseline: base, working: base, dirty: false });
  supabase.auth.getSession.mockResolvedValue({ data: { session: { user: { id: OWNER }, access_token: 't' } } });
  supabase.rpc.mockImplementation(async (name, a) => {
    const stamp = `2026-12-14T00:00:0${++tick}Z`;
    let record = null;
    if (a.p_kind === 'create') {
      record = { currency: 'PHP', category: 'Other', source: 'manual', is_pending: false, ...a.p_payload, id: a.p_record_id, user_id: OWNER, created_at: stamp, updated_at: stamp };
      remote.transactions.push(record);
    } else {
      const cur = remote.transactions.find(x => x.id === a.p_record_id);
      if (!cur || cur.updated_at !== a.p_expected_updated_at) return { error: { code: '40001', message: 'stale' } };
      if (a.p_kind === 'delete') remote.transactions = remote.transactions.filter(x => x.id !== a.p_record_id);
      else { record = { ...cur, ...a.p_payload, updated_at: stamp }; remote.transactions = remote.transactions.map(x => x.id === record.id ? record : x); }
    }
    return { data: { ownerId: OWNER, operationId: a.p_operation_id, recordId: a.p_record_id, revision: (a.p_revision || 0) + 1, record } };
  });
});

async function refreshLikeApp() {
  await recoverHybridWorkspace(OWNER);
  const captured = (await listOwnerSyncOperations(OWNER)).map(op => op.id);
  const previous = loadOfflineWorkspace(OWNER);
  let confirmed = JSON.parse(JSON.stringify(remote));
  if (previous?.dirty) {
    const result = await reconcileAndCommitOfflineWorkspace({
      ownerId: OWNER, workspace: previous, fetchRemote: async () => JSON.parse(JSON.stringify(remote)),
      insertAccount: jest.fn(), updateAccountCAS: jest.fn(), insertTransaction: insertOfflineTransaction,
      updateTransactionCAS: updateOfflineTransactionCAS, deleteTransactionCAS: deleteOfflineTransactionCAS,
      uploadReceipt: jest.fn(), assertOwner: async () => {},
    });
    expect(result.ok).toBe(true);
    confirmed = { financial_accounts: result.workspace.working.financial_accounts, transactions: result.workspace.working.transactions };
  }
  const shared = { ...loadOfflineWorkspace(OWNER)?.working, ...confirmed };
  saveOfflineWorkspace(OWNER, { version: 2, owner: OWNER, baseline: shared, working: shared, dirty: false, pendingDeletions: {}, deletedRows: {} });
  await acknowledgeReconciledWorkspace(OWNER, confirmed, captured);
}

test('a Shortcut row saved on the device can be edited and deleted after it syncs', async () => {
  const row = { merchant: 'Jollibee', amount: 250, transaction_type: 'expense', category: 'Food', account_id: A,
    occurred_at: '2026-12-14T05:59:00.000Z', note: 'Logged from Apple Pay · BPI', id: T, source: 'applepay', external_reference: undefined };
  await persistHybridLocalRows(OWNER, 'transactions', [row]);
  await refreshLikeApp();
  expect((await listLocalFinanceRecords(OWNER, 'transactions'))[0].updated_at).toBe(remote.transactions[0].updated_at);
  const shown = loadOfflineWorkspace(OWNER).working.transactions.find(x => x.id === T);
  const update = { account_id: A, transfer_to_account_id: null, transaction_type: 'expense', amount: 260, currency: 'PHP', merchant: 'Jollibee', category: 'Food', note: shown.note, payment_reference: null, receipt_note: null, receipt_path: null, occurred_at: shown.occurred_at };
  await writeHybridFinance({ group: 'transactions', kind: 'update', recordId: T, payload: update });
  await writeHybridFinance({ group: 'transactions', kind: 'delete', recordId: T, payload: null });
  expect(remote.transactions).toHaveLength(0);
});

test('a Shortcut row written by the server (never on this device) can be edited and deleted', async () => {
  const serverRow = { id: T, user_id: OWNER, account_id: A, transfer_to_account_id: null, transaction_type: 'expense', amount: 250, currency: 'PHP', merchant: 'Jollibee', category: 'Food', note: 'Logged from Apple Pay', occurred_at: '2026-12-14T05:59:00.000Z', source: 'applepay', external_reference: 'ref-1', is_pending: false, created_at: '2026-12-14T05:59:01Z', updated_at: '2026-12-14T05:59:01Z' };
  remote.transactions.push(serverRow);
  await refreshLikeApp();
  expect((await listLocalFinanceRecords(OWNER, 'transactions')).map(r => r.id)).toEqual([T]);
  const update = { account_id: A, transfer_to_account_id: null, transaction_type: 'expense', amount: 260, currency: 'PHP', merchant: 'Jollibee', category: 'Food', note: serverRow.note, payment_reference: null, receipt_note: null, receipt_path: null, occurred_at: serverRow.occurred_at };
  await writeHybridFinance({ group: 'transactions', kind: 'update', recordId: T, payload: update });
  await writeHybridFinance({ group: 'transactions', kind: 'delete', recordId: T, payload: null });
  expect(remote.transactions).toHaveLength(0);
});

test('a record with an unsynced device change keeps its projection and stays fenced', async () => {
  const serverRow = { id: T, user_id: OWNER, account_id: A, transfer_to_account_id: null, transaction_type: 'expense', amount: 250, currency: 'PHP', merchant: 'Jollibee', category: 'Food', note: null, occurred_at: '2026-12-14T05:59:00.000Z', source: 'applepay', external_reference: null, is_pending: false, updated_at: '2026-12-14T05:59:01Z' };
  remote.transactions.push(serverRow);
  await refreshLikeApp();
  // An edit made on the device, not yet uploaded.
  await persistHybridLocalRows(OWNER, 'transactions', [{ ...serverRow, amount: 999 }]);
  const pending = (await listOwnerSyncOperations(OWNER)).filter(op => op.status === 'pending');
  expect(pending).toHaveLength(1);
  // A cloud read that does not yet carry that change must not rebase the record under it.
  await acknowledgeReconciledWorkspace(OWNER, { financial_accounts: [account], transactions: [{ ...serverRow, updated_at: '2026-12-14T06:30:00Z' }] }, pending.map(op => op.id));
  expect((await listLocalFinanceRecords(OWNER, 'transactions'))[0].amount).toBe(999);
  expect((await listOwnerSyncOperations(OWNER)).filter(op => op.status === 'pending')).toHaveLength(1);
  await expect(writeHybridFinance({ group: 'transactions', kind: 'delete', recordId: T, payload: null })).rejects.toThrow('Sync the pending change');
});

test('a cloud row owned by someone else never enters this owner\'s projection', async () => {
  const foreign = { id: T, user_id: '123e4567-e89b-42d3-a456-426614174777', account_id: A, transaction_type: 'expense', amount: 5, merchant: 'X', occurred_at: '2026-12-14T05:59:00.000Z', updated_at: '2026-12-14T05:59:01Z' };
  await acknowledgeReconciledWorkspace(OWNER, { financial_accounts: [account], transactions: [foreign] }, []);
  expect(await listLocalFinanceRecords(OWNER, 'transactions')).toEqual([]);
});
