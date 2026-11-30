import React,{useEffect,useRef,useState} from 'react';
import {QRCodeSVG} from 'qrcode.react';
const actions={pending:['approve','reject'],approved:['begin','reject'],processing:['paid','failed']};
const labels={approve:'Approve request',reject:'Reject and return points',begin:'Claim exclusive payout',paid:'Record completed payment',failed:'Confirm no payment and release points'};
export default function OwnerWithdrawals({payload,request,refresh,actor}){
 const [selected,setSelected]=useState(null),[qr,setQr]=useState(''),[reference,setReference]=useState(''),[confirmed,setConfirmed]=useState(false),[busy,setBusy]=useState(false),[notice,setNotice]=useState('');
 const generation=useRef(0);
 useEffect(()=>()=>{generation.current++;},[]);
 const rows=payload?.requests||[],row=rows.find(x=>x.id===selected),mine=row?.state!=='processing'||row.processing_actor===actor;
 function choose(id){generation.current++;setSelected(id);setQr('');setReference('');setConfirmed(false);setNotice('');}
 async function reveal(){const token=++generation.current;setBusy(true);setNotice('');try{const result=await request({id:row.id});if(generation.current===token)setQr(result.qr||'');}catch{if(generation.current===token)setNotice('Payment QR is unavailable.');}finally{if(generation.current===token)setBusy(false);}}
 async function act(action){
  if(!row||!confirmed||busy||!mine)return;
  if(action==='paid'&&!/^[A-Za-z0-9-]{6,80}$/.test(reference.trim()))return;
  if(!window.confirm(labels[action]+'? Verify the recipient and actual settlement first. This does not send money.'))return;
  setBusy(true);setNotice('');
  try{await request({}, {action:'withdrawal_'+action,id:row.id,expected:row.state,confirmed:true,reference});setNotice('Request updated. No payment was sent by MOVO.');setQr('');setConfirmed(false);setReference('');await refresh();}
  catch{setNotice('Request changed or is unavailable. Refresh and reconcile before taking another action.');setQr('');setConfirmed(false);await refresh();}
  finally{setBusy(false);}
 }
 return <section className="occ-card occ-withdrawals">
  <div className="occ-heading"><div><h3>Referral withdrawals</h3><p>Manual settlement · Philippine peso · one exclusive processing actor</p></div><span className="occ-tag">Owner MFA</span></div>
  <div className="occ-table-scroll"><table><thead><tr><th>Request</th><th>Amount</th><th>Points</th><th>Status</th><th>Review</th></tr></thead><tbody>
   {rows.map(item=><tr key={item.id}><td data-label="Request"><strong>{item.id.slice(0,8)}</strong><small>{item.user_id?.slice(0,8)||'Erased account'}</small></td><td data-label="Amount">₱{(item.amount_centavos/100).toLocaleString('en-PH')}</td><td data-label="Points">{item.points.toLocaleString()}</td><td data-label="Status"><span className={'occ-tag '+(item.state==='paid'?'occ-good':'')}>{item.state}</span></td><td><button type="button" className="occ-small-button" disabled={busy} onClick={()=>choose(item.id)}>Review</button></td></tr>)}
   {!rows.length&&<tr><td colSpan={5}>No requests returned.</td></tr>}
  </tbody></table></div>
  {row&&<section className="occ-withdrawal-review">
    <h3>Request {row.id.slice(0,8)}</h3><p>₱{(row.amount_centavos/100).toLocaleString('en-PH')} · {row.state}</p>
    {!mine&&<p role="status">Another authorized owner has claimed this payout. Do not send money.</p>}
    {mine&&actions[row.state]&&<>
      <button type="button" className="occ-secondary" onClick={reveal} disabled={busy}>Review payment QR</button>
      {qr&&<div className="occ-withdrawal-qr"><QRCodeSVG value={qr} size={216} level="M" marginSize={4}/><p>Check the payee in your payment provider. The QR checksum is not identity verification.</p><button type="button" className="occ-small-button" onClick={()=>setQr('')}>Hide QR</button></div>}
      {row.state==='processing'&&<label>External settlement reference<input value={reference} maxLength={80} onChange={e=>setReference(e.target.value)} disabled={busy}/></label>}
      <label className="occ-check"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/>I verified this action and understand MOVO does not transfer funds. For release, confirm no money was sent.</label>
      <div className="occ-withdrawal-actions">{actions[row.state].map(action=><button type="button" key={action} className={['reject','failed'].includes(action)?'occ-danger':'occ-primary'} disabled={!confirmed||busy||(action==='paid'&&!/^[A-Za-z0-9-]{6,80}$/.test(reference.trim()))} onClick={()=>act(action)}>{labels[action]}</button>)}</div>
    </>}
    {notice&&<p role="status">{notice}</p>}
  </section>}
 </section>;
}
