import React, {useEffect,useRef,useState} from 'react';
import {t as tr} from '../lib/i18n';
import {formatDate,money,shown} from '../lib/format';
import {newRecordId} from '../lib/recordId';
import {proofHistory,readProof,removeProof,uploadProof} from '../lib/receivableReceipts';
import {receiptLabel,invalidReceipt,uploadError,useProofAccess} from './ReceivableSave';
import Icon from './Icon';
import {Sheet} from './ui';
import {ReceiptField} from './ReceiptField';

const failed=()=>tr('Could not open this receipt. Check your connection and sign-in.');

function DocumentPage({file}){
  const [page,go]=useState(1);
  const [doc,setDoc]=useState(null);
  const [failure,fail]=useState(false);
  const surface=useRef(null);
  useEffect(()=>{
    let disposed=false,job;
    const load=async()=>{
      const pdf=await import('pdfjs-dist/legacy/build/pdf.mjs');
      pdf.GlobalWorkerOptions.workerSrc='/ocr/pdf.worker.min.mjs';
      const data=new Uint8Array(await file.arrayBuffer());
      if(disposed)return;
      // Only paint the page into a bounded canvas. No links, XFA, scripts or
      // HTML. Keep standard and embedded fonts for text-only receipts.
      job=pdf.getDocument({data,isEvalSupported:false,enableXfa:false,useWorkerFetch:false,
        useSystemFonts:true,maxImageSize:16000000,verbosity:0});
      const loaded=await job.promise;
      if(!disposed)setDoc(loaded);
    };
    load().catch(()=>{if(!disposed)fail(true);});
    return ()=>{disposed=true;job?.destroy().catch(()=>{});};
  },[file]);
  useEffect(()=>{
    if(!doc)return;
    let disposed=false,task;
    const render=async()=>{
      const current=await doc.getPage(page);
      if(disposed)return;
      const view=current.getViewport({scale:1});
      const viewport=current.getViewport({scale:Math.min(2,1800/Math.max(view.width,view.height))});
      const canvas=surface.current;
      canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
      task=current.render({canvasContext:canvas.getContext('2d'),viewport,annotationMode:0});
      await task.promise;
      if(!disposed)canvas.dataset.rendered=String(page);
    };
    render().catch(()=>{if(!disposed)fail(true);});
    return ()=>{disposed=true;task?.cancel();};
  },[doc,page]);
  if(failure)return <p role="alert">{failed()}</p>;
  return <>
    {!doc&&<p role="status">{tr('Please wait…')}</p>}
    <canvas key={page} ref={surface} role="img" aria-label={tr('Receipt')+' · '+page}/>
    {doc?.numPages>1&&<div className="owed-controls">
      <button disabled={page===1} type="button" onClick={()=>go(page-1)}>{tr('Previous')}</button>
      <span aria-live="polite">{page} / {doc.numPages}</span>
      <button disabled={page===doc.numPages} type="button" onClick={()=>go(page+1)}>{tr('Next')}</button>
    </div>}
  </>;
}
function ReceiptPreview({file,close}){
  const [url,assign]=useState('');
  const [broken,fail]=useState(false);
  useEffect(()=>{
    const address=URL.createObjectURL(file);
    assign(address);
    return ()=>URL.revokeObjectURL(address);
  },[file]);
  return <div className="owed-preview">
    {file.type==='application/pdf'?<DocumentPage file={file}/>:broken?<p role="alert">{failed()}</p>:
      url&&<img src={url} alt={tr('Receipt')} onError={()=>fail(true)}/>}
    <div className="owed-controls">
      <button type="button" onClick={close}>{tr('Close')}</button>
      {url&&<a href={url} download={'MOVO-'+file.name} rel="noopener noreferrer"><Icon name="download" size={17}/>{tr('Download')}</a>}
    </div>
  </div>;
}

export default function Receipts({c,offline,record,close}){
  const {owner,current,read,write}=useProofAccess(c,offline);
  const [revision,refresh]=useState(0);
  const [content,load]=useState(null);
  const [selected,choose]=useState(null);
  const [preview,view]=useState(null);
  const [confirm,ask]=useState(null);
  const [error,message]=useState('');
  const [busy,working]=useState(false);
  const guard=useRef(false);
  const writable=!offline&&c.can?.('cloudWrite')===true;
  const update=()=>{load(null);choose(null);ask(null);message('');refresh(v=>v+1);};
  const available=!offline&&c.show&&c.workspaceReady!==false;
  useEffect(()=>{
    if(!available){
      view(null);ask(null);choose(null);load(null);message('');
      return;
    }
    let alive=true;
    const hide=()=>{if(document.hidden){view(null);ask(null);}};
    document.addEventListener('visibilitychange',hide);
    proofHistory(owner,record,()=>alive&&read()).then(data=>{
      if(alive&&read())load(data);
      else if(alive)message(failed());
    }).catch(()=>{if(alive)message(failed());});
    return ()=>{alive=false;document.removeEventListener('visibilitychange',hide);};
  },[owner,record,revision,available,read]);
  const act=async(job,fallback)=>{
    if(guard.current||!read())return;
    guard.current=true;working(true);message('');
    try{await job();}
    catch(e){if(current())message(e?.message==='invalid_receipt'?invalidReceipt():fallback);}
    finally{guard.current=false;if(current())working(false);}
  };
  const attach=()=>act(async()=>{
    await uploadProof(owner,selected.binding,selected.file,write);
    if(current())update();
  },uploadError());
  const display=file=>act(async()=>{
    const blob=await readProof(owner,record,file,read);
    if(read())view(new File([blob],'receipt.'+file.ext,{type:blob.type}));
  },failed());
  const remove=file=>act(async()=>{
    await removeProof(owner,record,file,write);
    if(current())update();
  },tr('Could not remove receipt.'));
  return <Sheet title={tr('Receipts')} onClose={()=>!busy&&close()}>
    <div className="owed-proof-list">
      {!available?<p>{tr('Show balances and reconnect to view receipts.')}</p>:
        preview?<ReceiptPreview file={preview} close={()=>view(null)}/>:<>
          {error&&<p className="app-alert" role="alert">{error}</p>}
          {!content&&(!error?<p role="status">{tr('Please wait…')}</p>:
            <button type="button" className="secondary-button" onClick={update}>{tr('Retry')}</button>)}
          {content?.rows.length===0&&<p>{tr('No data yet')}</p>}
          {content?.rows.map(row=>{
            const editing=selected?.binding.event===row.id;
            const title=row.sent?tr('Money sent'):tr('Money received');
            return <section className="owed-payment" key={row.id}>
              <h3><span>{title}</span><bdi>{shown(c.show,money(row.amount,content.currency))}</bdi></h3>
              <small>{formatDate(row.day)}{row.reversed?' · '+tr('Reversed'):''}</small>
              {row.files.map((file,index)=><div key={file.id} className="owed-file">
                <div className="owed-controls">
                  <button type="button" disabled={busy} onClick={()=>display(file)}>
                    <Icon name="receipt" size={18}/>{tr('View receipt')} {index+1} · {file.ext.toUpperCase()}</button>
                  {writable&&<button type="button" disabled={busy||!!selected} onClick={()=>ask(file.id)}
                    aria-label={tr('Remove receipt')+' · '+title+' '+(index+1)}><Icon name="trash" size={17}/></button>}
                </div>
                {writable&&confirm===file.id&&<>
                  <p>{tr('Remove this receipt? The recorded amount will stay the same.')}</p>
                  <div className="owed-controls">
                    <button type="button" disabled={busy} onClick={()=>ask(null)}>{tr('Cancel')}</button>
                    <button type="button" disabled={busy} onClick={()=>remove(file)}>{tr('Remove receipt')}</button>
                  </div>
                </>}
              </div>)}
              {writable&&!row.reversed&&<>
                <ReceiptField addLabel={receiptLabel(row.sent)} form={editing?{receipt_file:selected.file}:{}}
                  disabled={busy||(!editing&&!!selected)} cloudMode setForm={next=>{
                    message('');ask(null);
                    choose(next.receipt_file?{binding:{record,event:row.id,id:newRecordId()},file:next.receipt_file}:null);
                  }}/>
                {editing&&<div className="owed-controls">
                  <button type="button" disabled={busy} onClick={()=>{choose(null);message('');}}>{tr('Cancel')}</button>
                  <button type="button" disabled={busy} onClick={attach}>{busy?tr('Saving…'):tr('Save receipt')}</button>
                </div>}
              </>}
            </section>;
          })}
        </>}
    </div>
  </Sheet>;
}
