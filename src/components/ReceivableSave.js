import React, {useCallback,useLayoutEffect,useRef,useState} from 'react';
import {t as tr} from '../lib/i18n';
import {bindProof,prepareProof,uploadProof} from '../lib/receivableReceipts';
import {Sheet} from './ui';
import {ReceiptField} from './ReceiptField';
import './ReceivableReceipts.css';

export const receiptLabel=sent=>sent?tr('Attach sent receipt'):tr('Attach received receipt');
export const invalidReceipt=()=>tr('Choose a JPG, PNG, WebP or PDF receipt up to 10 MB.');
export const uploadError=()=>tr('Upload not confirmed. Check Receipts before adding another copy.');

export function useProofAccess(c,offline){
  const owner=c.session?.user?.id,epoch=c.workspaceEpoch;
  const latest=useRef(null);
  useLayoutEffect(()=>{
    latest.current={c,offline};
    return ()=>{latest.current=null;};
  });
  const current=useCallback(()=>{
    const x=latest.current?.c;
    return !!(x&&owner&&x.session?.user?.id===owner&&x.workspaceEpoch===epoch&&x.workspaceReady!==false&&
      (!x.profileCurrent||x.profileCurrent()));
  },[owner,epoch]);
  const read=useCallback(()=>current()&&!latest.current.offline&&latest.current.c.show&&!document.hidden,[current]);
  const write=()=>read()&&latest.current.c.can?.('cloudWrite')===true;
  return {owner,current,read,write};
}

export function ProofPicker({c,offline,busy,form,setForm,sent}){
  return c.show&&!offline&&c.workspaceReady!==false&&c.can?.('cloudWrite')?
    <ReceiptField form={form} setForm={setForm} cloudMode disabled={busy} addLabel={receiptLabel(sent)}/>:
    <>
      <p className="form-note">{tr('To attach a receipt, show balances and connect with cloud write access.')}</p>
      {form.receipt_file&&<button className="secondary-button" type="button" disabled={busy}
        onClick={()=>setForm({...form,receipt_file:null})}>{tr('Remove receipt')}</button>}
    </>;
}

// A binding comes only from the confirmed ledger response. Even an ambiguous
// storage timeout can only produce an attachment retry.
export async function postWithReceipt(access,file,post,target){
  const {owner,current,write}=access;
  try{
    await prepareProof(owner,file,write);
    if(!write())throw Error('unavailable');
  }catch(e){
    return {error:e?.message==='invalid_receipt'?invalidReceipt():
      tr('Could not verify receipt access. Reconnect or remove the attachment before saving.')};
  }
  let row;
  try{row=await post();}
  catch{return {uncertain:true,error:tr('Save could not be confirmed. Check Owed to you before trying again.')};}
  if(!current())return null;
  let binding;
  try{
    binding=bindProof(owner,row,target);
    await uploadProof(owner,binding,file,write);
    return {saved:true};
  }catch{
    return {saved:true,retry:{kind:'proof-retry',binding,file}};
  }
}

// The retry sheet has no reference to the financial callback.
export function useReceivableSave({c,p,form,busy,setBusy,setSheet,setForm,setError,setNotice,run}){
  const access=useProofAccess(c,p.offline);
  const {current}=access;
  const saving=useRef(false);
  return async (post,success,target)=>{
    if(busy||saving.current)return;
    const file=form.receipt_file;
    saving.current=true;
    try{
      if(!file)return await run(post,success);
      setBusy(true);setError('');setNotice('');
      const result=await postWithReceipt(access,file,post,target);
      if(!current()||!result)return;
      if(result.error){
        setError(result.error);
        if(!result.uncertain)return;
      }
      setSheet(result.retry||null);
      setForm({});
      if(result.saved&&!result.retry){
        setNotice(tr(success));c.notify?.(tr(success));
      }
      try{
        await p.reload();
        if(current())await c.refreshFinance?.();
      }catch{
        if(current()&&result.saved)setError(tr('Saved. Refresh to see the latest balance.'));
      }
    }finally{
      saving.current=false;
      if(file&&current())setBusy(false);
    }
  };
}

export function ProofRetry({c,offline,sheet,close,saving}){
  const {owner,current,write}=useProofAccess(c,offline);
  const [busy,set]=useState(false);
  const [failure,fail]=useState(false);
  const active=useRef(false);
  const retry=async()=>{
    if(active.current||saving||!sheet.binding||!write())return;
    active.current=true;set(true);fail(false);
    try{
      await uploadProof(owner,sheet.binding,sheet.file,write);
      if(current()){close();c.notify?.(tr('Receipt attached'));}
    }catch{if(current())fail(true);}
    finally{active.current=false;if(current())set(false);}
  };
  return <Sheet title={tr('Receipt not confirmed')} onClose={()=>!busy&&!saving&&close()}>
    <p role="status">{tr('The amount was recorded. Retry only the attachment, or add it later from Receipts.')}</p>
    {failure&&<p className="app-alert" role="alert">{uploadError()}</p>}
    {sheet.binding&&<button className="primary-button" type="button" disabled={saving||busy||offline||!c.show||!c.can?.('cloudWrite')}
      onClick={retry}>{busy?tr('Saving…'):tr('Retry attachment')}</button>}
    <button className="secondary-button" type="button" disabled={busy||saving} onClick={close}>{tr('Close')}</button>
  </Sheet>;
}
