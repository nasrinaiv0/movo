import React,{act} from 'react';
import {createRoot} from 'react-dom/client';
import FinancialPlanning from './FinancialPlanning';
import ScheduledDuePrompt from '../components/ScheduledDuePrompt';
import {ConfirmHost} from '../components/ConfirmDialog';
import {newRecordId} from '../lib/recordId';
import * as repo from '../lib/obligationsRepository';
import * as bills from '../lib/billsRepository';
import * as proofs from '../lib/receivableReceipts';
import * as schedules from '../lib/scheduledTransactions';
import * as reminders from '../lib/paymentReminderCenter';
import * as notifications from '../lib/paymentNotifications';
import * as attempts from '../lib/paymentAttempts';

jest.mock('../lib/obligationsRepository');
jest.mock('../lib/billsRepository');
jest.mock('../lib/scheduledTransactions');
jest.mock('../lib/paymentNotifications');
jest.mock('../lib/paymentAttempts');
jest.mock('../lib/paymentReminderCenter',()=>({
  ...jest.requireActual('../lib/paymentReminderCenter'),
  getReminderPreferences:jest.fn(),listReminderEvents:jest.fn(),recordReminderEvent:jest.fn(),
}));
jest.mock('../lib/receivableReceipts',()=>({
  ...jest.requireActual('../lib/receivableReceipts'),
  prepareProof:jest.fn(),uploadProof:jest.fn(),removeProof:jest.fn(),proofHistory:jest.fn(),
}));
global.IS_REACT_ACT_ENVIRONMENT=true;
const owner=newRecordId(),record=newRecordId(),event=newRecordId();
const cash={id:newRecordId(),name:'Sample cash',currency:'PHP',account_type:'cash',balance:3200};
const row={id:record,user_id:owner,name:'Sample trip',currency:'PHP',opening_amount:1600,
  opening_outstanding_amount:1600,outstanding_amount:1600,account_id:cash.id,status:'active'};
const entry={id:event,receivable_id:record,user_id:owner,event_type:'collected',amount:800,currency:'PHP'};
const receipt=new File(['%PDF-1.7\n%%EOF'],'upload.pdf',{type:'application/pdf'});
const file={record,event,id:newRecordId(),ext:'pdf'};
const history={currency:'PHP',rows:[{id:event,sent:false,amount:800,day:'2026-02-02',files:[file]},
  {id:'opening',sent:true,amount:1600,day:'2026-01-01',files:[]}]};
let c,root,el;
const render=async()=>act(async()=>root.render(<ConfirmHost><FinancialPlanning c={c}/></ConfirmHost>));
const sheet=()=>document.querySelector('[role="dialog"]');
const click=async el=>act(async()=>el.click());
const action=title=>[...document.querySelectorAll('button')].find(b=>b.textContent.trim()===title);
const select=async(type,selector='select')=>act(async()=>{
  const input=sheet().querySelector(selector);
  input.value=type;
  input.dispatchEvent(new Event('change',{bubbles:true}));
});
const input=async(node,value)=>act(async()=>{
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(node,value);
  node.dispatchEvent(new Event('input',{bubbles:true}));
});
const choose=async(label,file=receipt)=>{
  const button=sheet().querySelector('button[aria-label="'+label+'"]');
  expect(button?.type).toBe('button');
  const picker=button.parentNode.querySelector('input[type=file]');
  const open=jest.spyOn(picker,'click');
  await click(button);
  expect(open).toHaveBeenCalledTimes(1);
  await act(async()=>{
    Object.defineProperty(picker,'files',{value:[file],configurable:true});
    picker.dispatchEvent(new Event('change',{bubbles:true}));
  });
};
const submit=async(times=1)=>act(async()=>{
  const form=sheet().querySelector('form');
  for(let k=0;k<times;k++)form.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));
});
const collect=async()=>{
  await render();
  await click(action('Collect'));
  await input(sheet().querySelector('input[type=number]'),'800');
};
beforeEach(()=>{
  jest.resetAllMocks();
  for(const read of [repo.listLoans,repo.listGoals,repo.listGoalAllocations,repo.listPlanAllocations,
    bills.listBills,bills.listOccurrences,bills.listBillPayments])read.mockResolvedValue([]);
  repo.listReceivables.mockResolvedValue([row]);
  repo.createReceivable.mockResolvedValue(row);
  repo.recordReceivableEvent.mockResolvedValue(entry);
  proofs.prepareProof.mockResolvedValue();
  proofs.uploadProof.mockResolvedValue(file);
  proofs.proofHistory.mockResolvedValue(history);
  el=document.createElement('div');document.body.appendChild(el);root=createRoot(el);
  c={planTab:'owed',cloudMode:true,base:'PHP',show:true,prefs:{},accountsView:[cash],toBase:v=>v,
    can:key=>key==='cloudWrite',workspaceReady:true,workspaceEpoch:1,profileCurrent:()=>true,
    go:jest.fn(),notify:jest.fn(),refreshFinance:jest.fn().mockResolvedValue(),session:{user:{id:owner}}};
});
afterEach(()=>{act(()=>root.unmount());el.remove();});
test.each([false,true])('sent receipt when lending now = %s',async lending=>{
  if(lending)repo.createReceivable.mockResolvedValue({...row,opening_outstanding_amount:0,initialEvent:{...entry,event_type:'lent'}});
  await render();
  await click([...el.querySelectorAll('.section-title button')].pop());
  await input(sheet().querySelector('form input'),'Sample trip');
  await input(sheet().querySelector('input[type=number]'),'1600');
  if(lending){
    await click(sheet().querySelector('input[type=checkbox]'));
    await select(cash.id,'#receivable-account');
  }
  await choose('Attach sent receipt');
  await submit(2);
  expect(repo.createReceivable).toHaveBeenCalledTimes(1);
  const saved=repo.createReceivable.mock.calls[0][0];
  expect(saved).toMatchObject({name:'Sample trip',new_lending:lending,account_id:lending?cash.id:''});
  expect(saved).not.toHaveProperty('receipt_file');
  expect(proofs.uploadProof).toHaveBeenCalledWith(owner,{record,event:lending?event:'opening',id:expect.any(String)},receipt,expect.any(Function));
  expect(sheet()).toBeNull();
});
test('a partial collection retry only uploads the original file to the same event',async()=>{
  proofs.uploadProof.mockRejectedValueOnce(Error('timeout'));
  await collect();await choose('Attach received receipt');await submit(2);
  expect(sheet().textContent).toContain('The amount was recorded');
  expect(sheet().querySelector('form')).toBeNull();
  await click(action('Retry attachment'));
  expect(repo.recordReceivableEvent).toHaveBeenCalledTimes(1);
  expect(repo.recordReceivableEvent.mock.calls[0][0]).toEqual({receivable_id:record,
    account_id:cash.id,event_type:'collected',amount:800,currency:'PHP',note:''});
  expect(proofs.uploadProof).toHaveBeenCalledTimes(2);
  const binding=proofs.uploadProof.mock.calls[0][1];
  expect(binding).toMatchObject({record,event});
  expect(proofs.uploadProof.mock.calls[1].slice(0,3)).toEqual([owner,binding,receipt]);
  expect(c.refreshFinance).toHaveBeenCalledTimes(1);
  expect(sheet()).toBeNull();
});
test('switching direction drops the previous file, and write-offs cannot attach receipts',async()=>{
  repo.recordReceivableEvent.mockResolvedValue({...entry,event_type:'amount_increased'});
  await collect();await choose('Attach received receipt');await select('written_off');
  expect(sheet().querySelector('input[type=file]')).toBeNull();
  await select('amount_increased');
  expect(sheet().textContent).not.toContain(receipt.name);
  await choose('Attach sent receipt');await submit();
  expect(repo.recordReceivableEvent.mock.calls[0][0].event_type).toBe('amount_increased');
  expect(proofs.uploadProof).toHaveBeenCalledWith(owner,expect.objectContaining({record,event}),receipt,expect.any(Function));
});
test('reject an invalid receipt before posting and let the user remove it',async()=>{
  proofs.prepareProof.mockRejectedValueOnce(Error('invalid_receipt'));
  await collect();await choose('Attach received receipt');await submit();
  expect(sheet().querySelector('[role=alert]').textContent).toContain('10 MB');
  expect(repo.recordReceivableEvent).not.toHaveBeenCalled();
  expect(proofs.uploadProof).not.toHaveBeenCalled();
  c={...c,show:false};
  await render();
  expect(sheet().textContent).not.toContain(receipt.name);
  await click(action('Remove receipt'));await submit();
  expect(repo.recordReceivableEvent).toHaveBeenCalledTimes(1);
  expect(proofs.uploadProof).not.toHaveBeenCalled();
});
test.each(['show','can'])('no direct picker without %s',async key=>{
  c[key]=key==='show'?false:()=>false;
  await collect();
  expect(sheet().querySelector('input[type=file]')).toBeNull();
  expect(sheet().textContent).toContain('To attach a receipt');
});
test.each(['owner','epoch','lock'])('a change of %s while awaiting the posting discards the file',async scope=>{
  let resolve;
  repo.recordReceivableEvent.mockImplementationOnce(()=>new Promise(done=>{resolve=done;}));
  await collect();await choose('Attach received receipt');await submit();
  expect(repo.recordReceivableEvent).toHaveBeenCalledTimes(1);
  c=scope==='owner'?{...c,session:{user:{id:newRecordId()}}}:scope==='lock'?{...c,workspaceReady:false}:{...c,workspaceEpoch:2};
  await render();await act(async()=>resolve(entry));
  expect(sheet()).toBeNull();
  expect(proofs.uploadProof).not.toHaveBeenCalled();
  expect(c.notify).not.toHaveBeenCalled();
});
test('settled receivables accept proof in both directions without any ledger write',async()=>{
  repo.listReceivables.mockResolvedValue([{...row,status:'settled',outstanding_amount:0}]);
  await render();expect(action('Collect').disabled).toBe(true);
  await click(action('Receipts'));
  for(const [label,target] of [['Attach sent receipt','opening'],['Attach received receipt',event]]){
    await choose(label);await click(action('Save receipt'));
    expect(proofs.uploadProof).toHaveBeenLastCalledWith(owner,expect.objectContaining({record,event:target}),receipt,expect.any(Function));
  }
  await click(sheet().querySelector('button[aria-label^="Remove receipt"]'));
  expect(proofs.removeProof).not.toHaveBeenCalled();
  await click(action('Cancel'));
  expect(proofs.removeProof).not.toHaveBeenCalled();
  await click(sheet().querySelector('button[aria-label^="Remove receipt"]'));
  await click(action('Remove receipt'));
  expect(proofs.removeProof).toHaveBeenCalledWith(owner,record,file,expect.any(Function));
  for(const write of [repo.recordReceivableEvent,repo.deleteReceivable,repo.updateReceivable,repo.createReceivable])
    expect(write).not.toHaveBeenCalled();
});
test('uncertain financial response asks for review without uploading or resubmitting',async()=>{
  repo.recordReceivableEvent.mockRejectedValueOnce(Error('transient internal transport error'));
  await collect();await choose('Attach received receipt');await submit(2);
  expect(sheet()).toBeNull();
  expect(el.textContent).toContain('Check Owed to you before trying again');
  expect(el.textContent).not.toContain('internal transport');
  expect(proofs.uploadProof).not.toHaveBeenCalled();
  expect(repo.recordReceivableEvent).toHaveBeenCalledTimes(1);
  expect(c.refreshFinance).toHaveBeenCalledTimes(1);
});
test('reminder can retry independently of ledger posting even if refresh fails',async()=>{
  const date=new Date().toLocaleDateString('en-CA');
  repo.listReceivables.mockResolvedValue([{...row,due_date:date}]);
  schedules.listScheduledTransactions.mockResolvedValue([]);
  reminders.getReminderPreferences.mockResolvedValue({enabled:true,reminder_days:[0]});
  reminders.listReminderEvents.mockResolvedValue([]);
  reminders.recordReminderEvent.mockResolvedValue(null);
  notifications.syncPaymentNotifications.mockResolvedValue();
  attempts.recordPaymentAttempt.mockResolvedValue();
  proofs.uploadProof.mockRejectedValueOnce(Error('timeout'));
  const onLogged=jest.fn().mockRejectedValue(Error('offline'));
  const props={receiptContext:c,onLogged,session:c.session,accountsView:c.accountsView};
  await act(async()=>root.render(<ScheduledDuePrompt {...props}/>));
  expect(sheet().textContent).toContain('Collection due');
  await select(cash.id,'#scheduled-account');
  await input(sheet().querySelector('input[type=number]'),'800');
  await choose('Attach received receipt');await submit(2);
  expect(sheet().textContent).toContain('The amount was recorded');
  await click(action('Retry attachment'));
  expect(sheet()).toBeNull();
  expect(repo.recordReceivableEvent).toHaveBeenCalledTimes(1);
  expect(repo.recordReceivableEvent).toHaveBeenCalledWith(expect.objectContaining({
    event_type:'collected',receivable_id:record,amount:'800',account_id:cash.id,
  }));
  expect(onLogged).toHaveBeenCalledTimes(1);
  expect(attempts.recordPaymentAttempt).toHaveBeenCalledTimes(1);
  expect(proofs.uploadProof.mock.calls[0].slice(0,3)).toEqual(proofs.uploadProof.mock.calls[1].slice(0,3));
});
