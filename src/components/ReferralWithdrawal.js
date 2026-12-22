import React, {useEffect,useRef,useState} from 'react';
import {loadQrDecoder} from '../lib/qrDecoder';
import Icon from './Icon';
import {t as tr} from '../lib/i18n';
import {newRecordId} from '../lib/recordId';
import {getWithdrawalHistory,requestWithdrawal} from '../lib/referrals';
import { getFormatLocale } from '../lib/format';

export async function readPaymentQr(file){
  if(!file || !['image/png','image/jpeg'].includes(file.type) || file.size>2*1024*1024) throw Error('invalid_payment_qr');
  const jsQR=await loadQrDecoder();
  const url=URL.createObjectURL(file);
  try{
    const image=new Image();
    await new Promise((resolve,reject)=>{image.onload=resolve;image.onerror=reject;image.src=url;});
    const w=image.naturalWidth,h=image.naturalHeight;
    if(!w||!h||w>4096||h>4096)throw Error('invalid_payment_qr');
    const scale=Math.min(1,1024/Math.max(w,h));
    const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(w*scale));canvas.height=Math.max(1,Math.round(h*scale));
    const ctx=canvas.getContext('2d',{willReadFrequently:true});if(!ctx)throw Error('invalid_payment_qr');
    ctx.drawImage(image,0,0,canvas.width,canvas.height);
    const data=ctx.getImageData(0,0,canvas.width,canvas.height);
    const code=jsQR(data.data,data.width,data.height,{inversionAttempts:'attemptBoth'})?.data;
    canvas.width=0;canvas.height=0;
    if(!code||code.length>1024||!/^000201/.test(code))throw Error('invalid_payment_qr');
    return code;
  }finally{URL.revokeObjectURL(url);}
}
const stateLabels={pending:'Pending',approved:'Approved',processing:'Processing',paid:'Paid',rejected:'Rejected'};
export default function ReferralWithdrawal({session,points,enabled,onBalance}){
  const [open,setOpen]=useState(false),[blocks,setBlocks]=useState('1'),[qr,setQr]=useState(''),[fileName,setFileName]=useState(''),[fileError,setFileError]=useState(false),[notice,setNotice]=useState(''),[requests,setRequests]=useState([]),[busy,setBusy]=useState(false),[reading,setReading]=useState(false),[historyError,setHistoryError]=useState(false),[historyLoading,setHistoryLoading]=useState(true);
  const alive=useRef(true),pendingId=useRef(null),fileGeneration=useRef(0);
  const storageKey='movo.withdrawal.request.v1.'+session.user.id;
  useEffect(()=>{alive.current=true;return()=>{alive.current=false;fileGeneration.current++;};},[]);
  useEffect(()=>{
    let active=true;
    getWithdrawalHistory(session).then(data=>{if(active){setRequests(Array.isArray(data.requests)?data.requests:[]);setHistoryError(false);}}).catch(()=>{if(active)setHistoryError(true);}).finally(()=>{if(active)setHistoryLoading(false);});
    return()=>{active=false;};
  },[session]);
  const count=Number(blocks),cost=count*1000,activeRequest=requests.some(x=>['pending','approved','processing'].includes(x.state));
  const eligible=enabled&&!activeRequest&&!historyLoading&&!historyError&&points>=1000;
  async function selectFile(event){
    const file=event.target.files?.[0],generation=++fileGeneration.current;event.target.value='';if(!file){setReading(false);return;}
    setQr('');setFileName(file.name);setFileError(false);setNotice('');
    setReading(true);
    try{const value=await readPaymentQr(file);if(alive.current&&generation===fileGeneration.current)setQr(value);}
    catch{if(alive.current&&generation===fileGeneration.current){setFileError(true);setNotice(tr('Could not read a supported payment QR.'));}}
    finally{if(alive.current&&generation===fileGeneration.current)setReading(false);}
  }
  async function submit(event){
    event.preventDefault();
    if(!eligible||busy||reading||!qr||!Number.isInteger(count)||count<1||count>100||cost>points)return;
    setBusy(true);setNotice('');
    try{
      let id=pendingId.current;try{id=id||window.localStorage.getItem(storageKey);}catch{/* no storage */}
      id=id||newRecordId();pendingId.current=id;try{window.localStorage.setItem(storageKey,id);}catch{/* retain in memory */}
      const result=await requestWithdrawal(session,{requestId:id,points:cost,qr});
      if(!result?.id||!Number.isInteger(result.points))throw Error('withdrawals_unavailable');
      pendingId.current=null;try{window.localStorage.removeItem(storageKey);}catch{/* no storage */}
      if(!alive.current)return;
      onBalance(result.points);setQr('');setFileName('');setFileError(false);setOpen(false);setNotice(tr('Withdrawal request submitted.'));
      try{const data=await getWithdrawalHistory(session);if(alive.current)setRequests(Array.isArray(data.requests)?data.requests:[]);}
      catch{if(alive.current)setHistoryError(true);}
    }catch(error){
      // Ambiguous transport failure retains the same ID. Definitive validation errors may be retried after correction.
      if(['invalid_withdrawal','not_enough_points','verified_account_required'].includes(error?.code)){pendingId.current=null;try{window.localStorage.removeItem(storageKey);}catch{/* no storage */}}
      if(alive.current){setNotice(tr('Could not submit the withdrawal. Try again.'));try{const data=await getWithdrawalHistory(session);if(alive.current)setRequests(Array.isArray(data.requests)?data.requests:[]);}catch{if(alive.current)setHistoryError(true);}}
    }finally{if(alive.current)setBusy(false);}
  }
  return <section className="referral-v2-withdrawal">
    <button type="button" className="referral-v2-option" disabled={!eligible||busy} aria-expanded={open} onClick={()=>{setOpen(v=>!v);setQr('');setFileName('');setFileError(false);setNotice('');fileGeneration.current++;setReading(false);}}>
      <span className="referral-v2-option-icon"><Icon name="wallet" size={20}/></span><span><strong>{tr('Withdraw')}</strong><small>1,000 {tr('Points')} = ₱100</small></span><Icon name="chevron" size={18}/>
    </button>
    {(!enabled||historyError)&&<p className="referral-note">{tr('Withdrawal is not available.')}</p>}
    {open&&eligible&&<form className="referral-v2-withdraw-form" onSubmit={submit}>
      <label>{tr('Points')}<input type="number" min="1" max={Math.min(100,Math.floor(points/1000))} step="1" value={blocks} onChange={e=>setBlocks(e.target.value)} disabled={busy}/><small>× 1,000</small></label>
      <p className="referral-v2-amount">{tr('Amount')} <strong>₱{Number.isInteger(count)&&count>0&&count<=100?(count*100).toLocaleString('en-PH'):'—'}</strong></p>
      <label className={'referral-v2-upload'+(qr?' is-ready':fileError?' is-invalid':'')}>
        <span className="referral-v2-upload-icon"><Icon name={qr?'check':'scan'} size={22}/></span>
        <span className="referral-v2-upload-text">
          <strong>{tr('Upload payment QR')}</strong>
          <small className="referral-v2-upload-name" dir="auto">{fileName||tr('PNG or JPEG, up to 2 MB')}</small>
        </span>
        <input type="file" aria-label={tr('Upload payment QR')} aria-describedby="referral-payment-qr-status" accept="image/png,image/jpeg" onChange={selectFile} disabled={busy||reading}/>
      </label>
      <div id="referral-payment-qr-status" className="referral-v2-upload-status" role="status" aria-live="polite">
        {reading?tr('Processing'):qr?tr('Payment QR ready.'):fileError?tr('Could not read a supported payment QR.'):''}
      </div>
      <button type="submit" className="primary-button" disabled={busy||reading||!qr||!Number.isInteger(count)||count<1||count>100||cost>points}>{tr('Request withdrawal')}</button>
    </form>}
    {notice&&!fileError&&<p role="status" className="referral-note">{notice}</p>}
    {requests.length>0&&<section className="referral-v2-history"><h3>{tr('Withdrawal history')}</h3>{requests.map(row=><div className="referral-v2-history-row" key={row.id}><span><strong>₱{(row.amount_centavos/100).toLocaleString('en-PH')}</strong><small>{row.points.toLocaleString(getFormatLocale())} {tr('Points')}</small></span><span className={'referral-v2-state state-'+row.state}>{tr(stateLabels[row.state]||'Unavailable')}</span></div>)}</section>}
  </section>;
}
