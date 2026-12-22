import {checkedWorkspace} from './checkedWorkspace';
import {accountBalance} from './financeCalculations';
import {readPulse,confirmedRemovals} from './liveSessions';
import {fetchOfflineSyncCloud,insertOfflineTransaction,updateOfflineTransactionCAS,deleteOfflineTransactionCAS} from './offlineSyncCloudAdapter';
import {loadPreferences} from './financeRepository';
import {listOccurrences} from './billsRepository';

jest.mock('./liveSessions',()=>({readPulse:jest.fn(),samePulse:(a,b)=>a.version===b.version,confirmedRemovals:jest.fn(),isRevoked:()=>false}));
jest.mock('./offlineSyncCloudAdapter',()=>({
  fetchOfflineSyncCloud:jest.fn(), insertOfflineTransaction:jest.fn(),
  updateOfflineTransactionCAS:jest.fn(),deleteOfflineTransactionCAS:jest.fn()
}));
jest.mock('./offlineReadCache',()=>({isOfflineFallback:()=>false}));
jest.mock('./financeRepository',()=>({loadPreferences:jest.fn(),listBudgets:async()=>[],listAutomationInbox:async()=>[]}));
jest.mock('./obligationsRepository',()=>({listAccountingPostings:async()=>[],listAccountingActivities:async()=>[]}));
jest.mock('./billsRepository',()=>({listBills:async()=>[],listOccurrences:jest.fn(async()=>[])}));

const owner='123e4567-e89b-42d3-a456-426614174000';
const wallet={id:'123e4567-e89b-42d3-a456-426614174001',name:'First',user_id:owner,opening_balance:429.35,currency:'PHP'};
const income={id:'123e4567-e89b-42d3-a456-426614174002',user_id:owner,account_id:wallet.id,transaction_type:'income',amount:80,currency:'PHP'};
const lunch={...income,id:'123e4567-e89b-42d3-a456-426614174003',transaction_type:'expense',amount:45};
const ledger=(...transactions)=>({financial_accounts:[wallet],transactions});
const before={owner,session:'device-b',version:'v1'};
const args={owner,before,current:()=>true,canUpload:false};
const settings={prefs:{accent:'green',plans:[{id:'a'}]},stickers:[],updated_at:'v1'};

beforeEach(()=>{
  listOccurrences.mockResolvedValue([]);
  readPulse.mockResolvedValue(before);confirmedRemovals.mockResolvedValue(false);
  fetchOfflineSyncCloud.mockResolvedValue(ledger(income));
  loadPreferences.mockResolvedValue(settings);
});
afterEach(()=>{
  expect(insertOfflineTransaction).not.toHaveBeenCalled();
  expect(updateOfflineTransactionCAS).not.toHaveBeenCalled();
  expect(deleteOfflineTransactionCAS).not.toHaveBeenCalled();
});
test('device B can recover its own paid history with read access only, including settings',async()=>{
  const snapshot=await checkedWorkspace(args);
  expect(snapshot.accountsTransactions).toEqual(ledger(income));
  expect(accountBalance(wallet,snapshot.accountsTransactions.transactions)).toBe(509.35);
  expect(snapshot.preferences).toEqual(settings);
  expect(listOccurrences).toHaveBeenCalledWith(expect.any(String),expect.any(String),{generate:false});
});
test('device A receives B’s deposit while holding an unsent local expense with no duplicate',async()=>{
  const previous={baseline:ledger(),working:ledger(lunch),dirty:true,requiresManualSync:true};
  const result=await checkedWorkspace({...args,previous});
  expect(result.workingLedger.transactions).toEqual([income,lunch]);
  expect(result.accountsTransactions.transactions).toEqual([income]);
  expect(accountBalance(wallet,result.workingLedger.transactions)).toBe(464.35);
  expect(previous.working.transactions).toEqual([lunch]);
  expect(previous.requiresManualSync).toBe(true);
});
test('device B writes during paginated login, so the account, balance and preferences are all read again',async()=>{
  const second={...before,version:'v2'};
  readPulse.mockResolvedValue(second);
  fetchOfflineSyncCloud.mockResolvedValueOnce(ledger()).mockResolvedValue(ledger(income));
  loadPreferences.mockResolvedValueOnce(settings).mockResolvedValue({...settings,prefs:{accent:'mint'}});
  const result=await checkedWorkspace(args);
  expect(fetchOfflineSyncCloud).toHaveBeenCalledTimes(2);
  expect(result.preferences.prefs).toEqual({accent:'mint'});
  expect(result.accountsTransactions).toEqual(ledger(income));
  expect(result.pulse).toEqual(second);
});
test('stale edits, unexplained losses and account changes cannot certify new balances',async()=>{
  const previous={baseline:ledger(income),working:ledger({...income,amount:2}),dirty:true};
  fetchOfflineSyncCloud.mockResolvedValueOnce(ledger({...income,amount:45}));
  await expect(checkedWorkspace({...args,previous})).rejects.toMatchObject({review:true});
  fetchOfflineSyncCloud.mockResolvedValueOnce(ledger());
  await expect(checkedWorkspace({...args,previous:{...previous,working:ledger(income)}})).rejects.toMatchObject({review:true});
  readPulse.mockResolvedValueOnce({...before,owner:'other'});
  await expect(checkedWorkspace(args)).rejects.toMatchObject({retryable:true});
  fetchOfflineSyncCloud.mockResolvedValueOnce(ledger({...income,user_id:'other'}));
  await expect(checkedWorkspace(args)).rejects.toMatchObject({review:true});
});
test('a held deletion stays local while unrelated deposits arrive',async()=>{
  const previous={baseline:ledger(lunch),working:ledger(),dirty:true,
    pendingDeletions:{transactions:[lunch.id]},deletedRows:{transactions:{[lunch.id]:lunch}}};
  fetchOfflineSyncCloud.mockResolvedValueOnce(ledger(lunch,income));
  const result=await checkedWorkspace({...args,previous});
  expect(result.workingLedger.transactions).toEqual([income]);
  expect(result.accountsTransactions.transactions).toEqual([lunch,income]);
});
