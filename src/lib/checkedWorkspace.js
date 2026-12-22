import {listAccountingPostings,listAccountingActivities} from './obligationsRepository';
import {listBills,listOccurrences} from './billsRepository';
import {listAutomationInbox,listBudgets,loadPreferences} from './financeRepository';
import {isOfflineFallback} from './offlineReadCache';
import {planOfflineReconciliation} from './offlineReconciliation';
import {reconcileAndCommitOfflineWorkspace,withConfirmedRemovals} from './offlineSyncTransport';
import {assertOfflineSyncOwner,fetchOfflineSyncCloud,insertOfflineAccount,updateOfflineAccountCAS,
  insertOfflineTransaction,updateOfflineTransactionCAS,deleteOfflineTransactionCAS,uploadOfflineReceipt} from './offlineSyncCloudAdapter';
import {confirmedRemovals,readPulse,samePulse} from './liveSessions';
import {readRequiredFinancialCloudViews} from './cloudFinancialReadGate';
import {CLOUD_READ_TIMEOUT_MS,CLOUD_WRITE_TIMEOUT_MS,withTimeout} from './networkFailure';

const later=()=>Object.assign(Error('sync_changed_during_read'),{retryable:true});
const review=()=>Object.assign(Error('sync_review_required'),{review:true});
const dated=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
const timed=(fn,ms=CLOUD_WRITE_TIMEOUT_MS)=>(...args)=>withTimeout(fn(...args),ms);

// Only a stable pair of server markers can certify a set of independently
// paginated tables. An empty read with an unexplained missing row is unsafe.
async function snapshot(owner,before,current,preferencesReady,canUpload,retries=2){
  const today=new Date(),until=new Date(today);
  until.setDate(until.getDate()+30);
  if(!current()||before.owner!==owner)throw later();
  const [views,preferences]=await withTimeout(Promise.all([
    readRequiredFinancialCloudViews({
      accountsTransactions:()=>fetchOfflineSyncCloud(owner),
      postings:()=>listAccountingPostings(),
      activities:()=>listAccountingActivities(),
      inbox:()=>listAutomationInbox(),
      bills:()=>listBills(),
      billOccurrences:()=>listOccurrences(dated(until),dated(today),{generate:canUpload}),
      budgets:()=>listBudgets(),
    }),preferencesReady?loadPreferences(owner):null
  ]),CLOUD_READ_TIMEOUT_MS);
  if(!current()||Object.values(views).some(isOfflineFallback))throw later();
  if(preferences!=null&&(!preferences.prefs||typeof preferences.prefs!=='object'||Array.isArray(preferences.prefs)
    || (preferences.stickers!=null&&!Array.isArray(preferences.stickers))))throw review();
  for(const rows of [...Object.values(views),...Object.values(views.accountsTransactions)]){
    if(Array.isArray(rows)&&rows.some(row=>!row||typeof row!=='object'||(row.user_id&&row.user_id!==owner)))throw review();
  }
  const after=await readPulse(owner);
  if(!current()||before.owner!==after.owner||before.session!==after.session)throw later();
  if(!samePulse(before,after)){
    // Generating the next bill occurrences can itself advance this version.
    // Never accept partial reads or spin indefinitely under continuous edits.
    if(!retries)throw later();
    return snapshot(owner,after,current,preferencesReady,canUpload,retries-1);
  }
  return {...views,preferences,pulse:after};
}

export async function checkedWorkspace({owner,previous,before,current,preferencesReady=true,canUpload=true}){
  let data=await snapshot(owner,before,current,preferencesReady,canUpload);
  let uploaded=0,downloaded=0;
  if(previous?.dirty&&canUpload){
    // The initial reads have succeeded. Compare again before each guarded write.
    // The server operation ID and expected revision make ambiguous retries safe.
    const result=await reconcileAndCommitOfflineWorkspace({
      ownerId:owner,workspace:previous,fetchRemote:timed(fetchOfflineSyncCloud,CLOUD_READ_TIMEOUT_MS),
      insertAccount:timed(insertOfflineAccount),updateAccountCAS:timed(updateOfflineAccountCAS),
      insertTransaction:timed(insertOfflineTransaction),updateTransactionCAS:timed(updateOfflineTransactionCAS),
      deleteTransactionCAS:timed(deleteOfflineTransactionCAS),uploadReceipt:timed(uploadOfflineReceipt,CLOUD_READ_TIMEOUT_MS),
      assertOwner:timed(assertOfflineSyncOwner),shouldContinue:current,confirmRemovals:confirmedRemovals
    });
    if(!result.ok)throw review();
    if(!current())throw later();
    uploaded=result.uploaded;downloaded=result.downloaded;
    // Reversals and triggers can affect linked records beyond the direct write.
    data=await snapshot(owner,await readPulse(owner),current,preferencesReady,canUpload);
    if(before.session!==data.pulse.session)throw later();
    previous=result.workspace;
  }
  {
    // A fresh install needs the same owner, ID and completeness checks.
    const empty={financial_accounts:[],transactions:[]};
    const plan=await withConfirmedRemovals(planOfflineReconciliation({
      ownerId:owner,base:previous?.baseline||empty,local:previous?.working||empty,cloud:data.accountsTransactions,
      groups:['financial_accounts','transactions'],localDeletions:previous?.pendingDeletions,deletedRows:previous?.deletedRows
    }),owner,confirmedRemovals);
    if(!plan.ok||(plan.upload.length&&(canUpload||!previous?.dirty)))throw review();
    if(!canUpload&&plan.upload.length){
      // Rebase only independent edits. Do not acknowledge or transmit a held
      // operation merely because an owner can read their own remote rows.
      data.workingLedger=overlayPendingWrites(data.accountsTransactions,plan.upload);
    }
    downloaded+=plan.download.length;
  }
  if(!current())throw later();
  return {...data,uploaded,downloaded};
}

// Rebuild from the verified server rows so unrelated changes and confirmed
// deletions on device B are visible on device A, including while writes are held.
export function overlayPendingWrites(confirmed,actions){
  const working={};
  for(const group of ['financial_accounts','transactions']){
    const rows=new Map(confirmed[group].map(row=>[row.id,row]));
    for(const action of actions){
      if(action.group!==group)continue;
      if(action.change==='delete')rows.delete(action.id);
      else rows.set(action.id,action.record);
    }
    working[group]=[...rows.values()];
  }
  const accounts=new Set(working.financial_accounts.map(row=>row.id));
  for(const row of working.transactions){
    if([row.account_id,row.transfer_to_account_id].some(id=>id&&!accounts.has(id)))throw review();
  }
  return working;
}
