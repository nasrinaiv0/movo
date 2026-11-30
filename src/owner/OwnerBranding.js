import React,{useState,useRef} from 'react';
export default function OwnerBranding({payload,request,refresh,error,loading}){
  const [selected,setSelected]=useState(null),[preview,setPreview]=useState(''),[message,setMessage]=useState(''),[busy,setBusy]=useState(false);
  const [target,setTarget]=useState('android'),[version,setVersion]=useState(''),[confirmed,setConfirmed]=useState(false),[runId,setRunId]=useState(null);
  const running=useRef(false);
  if(error||!Array.isArray(payload?.approved)||!Array.isArray(payload?.drafts)){
    const setup=error==='branding_disabled';
    const storage=error==='branding_storage_unavailable';
    const title=setup?'Setup required':storage?'Private storage unavailable':error?'App Branding is temporarily unavailable':'Loading App Branding…';
    return <section className="occ-card occ-branding" aria-busy={loading||undefined}>
      <div role={error?'alert':'status'}>
        <h3>{title}</h3>
        {setup&&<p>Ask your release administrator to verify private branding storage and enable App Branding for this deployment.</p>}
        {storage&&<p>Check that the release branding bucket exists and is private, then reload.</p>}
      </div>
      {error&&<div><button type="button" className="occ-small-button" disabled={loading} onClick={refresh}>Reload status</button></div>}
    </section>;
  }
  const run=async work=>{if(running.current)return;running.current=true;setBusy(true);setMessage('');try{await work();}catch(e){setMessage(e.message||'Branding unavailable');}finally{running.current=false;setBusy(false);}};
  const upload=e=>{const file=e.target.files?.[0];e.target.value='';if(!file)return;
    run(async()=>{if(file.type!=='image/png'||file.size>2500000)throw Error('Use a 1024 × 1024 PNG, up to 2.5 MB.');
      const data=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(file);});
      const result=await request({}, {action:'branding_upload',png:String(data).split(',')[1]});
      setSelected({sha:result.sha,stage:'drafts'});setPreview(String(data));setMessage('Draft saved. Inspect previews before approving.');refresh();
    });};
  const inspect=item=>run(async()=>{const result=await request({sha:item.sha,stage:item.stage});setConfirmed(false);setRunId(null);setSelected(item);setPreview('data:image/png;base64,'+result.png);});
  const approve=()=>run(async()=>{const result=await request({}, {action:'branding_approve',sha:selected.sha,confirm:true});setSelected({sha:result.sha,stage:'approved'});setMessage('Approved for a future build. No store or installed app changed.');refresh();});
  const copy=()=>run(async()=>{await navigator.clipboard.writeText(selected.sha);setMessage('Build SHA copied. Paste into the protected AAB or iOS workflow.');});
  const build=()=>run(async()=>{setConfirmed(false);setRunId(null);const result=await request({}, {action:'branding_dispatch',sha:selected.sha,target,versionCode:Number(version),confirm:true});setRunId(result.runId||null);setMessage('Build requested. Review status in GitHub Actions. No publication requested.');});
  return <section className="occ-card occ-branding"><div className="occ-heading"><div><h3>App Icon &amp; Release Manager</h3><p>One master. Versioned drafts. Approved artwork only.</p></div></div>
    <label className="occ-brand-upload">Upload seasonal master<input type="file" accept="image/png" disabled={busy} onChange={upload}/><small>1024 × 1024 RGB/RGBA PNG · 2.5 MB maximum</small></label>
    {preview&&<><div className="occ-brand-previews">{['Google Play','Android round','iPhone / iPad','Web'].map((name,i)=><figure key={name}><img src={preview} alt={name+' artwork preview'} style={{borderRadius:i===1?'50%':i===2?'23%':'12%'}}/><figcaption>{name}</figcaption></figure>)}</div><p className="occ-chart-note">Mask approximations only; actual generated assets and device screenshots are build evidence.</p></>}
    {selected&&<div className="occ-brand-selection"><code>{selected.sha}</code><p>{selected.stage==='approved'?'Approved version · select an older version to roll back the next build.':'Draft · not eligible for a build.'}</p>{selected.stage==='drafts'?<button type="button" className="occ-small-button" disabled={busy} onClick={approve}>Approve this artwork</button>:<button type="button" className="occ-small-button" disabled={busy} onClick={copy}>Copy build SHA</button>}</div>}
    {selected?.stage==='approved'&&<div className="occ-brand-selection"><h3>Prepare build</h3>
      <p>Requires a recent MFA verification and reviewed main. Android signing still needs protected environment approval. iOS here is unsigned validation.</p>
      <label>Platform<select value={target} onChange={e=>{setTarget(e.target.value);setConfirmed(false);}} disabled={busy}><option value="android">Android AAB</option><option value="ios">iPhone / iPad validation</option><option value="store">Store icon package (no signing)</option></select></label>
      {target==='android'&&<label>Play version code<input type="number" min="1" max="2100000000" step="1" value={version} onChange={e=>{setVersion(e.target.value);setConfirmed(false);}} disabled={busy}/></label>}
      <label><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)} disabled={busy}/> Request this exact approved artwork; no store upload.</label>
      <button type="button" className="occ-small-button" disabled={busy||!payload?.dispatchReady||!confirmed||(target==='android'&&(!Number.isSafeInteger(Number(version))||Number(version)<1||Number(version)>2100000000))} onClick={build}>Request build</button>
      {!payload?.dispatchReady&&<p>Build dispatch is disabled until the release administrator configures it.</p>}
      {runId&&<a href={'https://github.com/nasrinaiv0/movo/actions/runs/'+runId} target="_blank" rel="noreferrer">View requested build</a>}
    </div>}
    <h3>Version history</h3>{['approved','drafts'].map(stage=><div key={stage}><h4>{stage==='approved'?'Approved / rollback':'Drafts'}</h4>{(payload?.[stage]||[]).map(item=><button type="button" className="occ-small-button occ-brand-version" disabled={busy} key={item.sha} onClick={()=>inspect(item)}>{item.sha.slice(0,12)}… · {item.createdAt?new Date(item.createdAt).toLocaleDateString():'Undated'}</button>)}{!payload?.[stage]?.length&&<p>No versions available.</p>}</div>)}
    {message&&<p role="status">{message}</p>}<p className="occ-chart-note">Store icon package exports the matching store images without signing or publishing. Upload to the store only after separate release approval. Premium icons are unchanged.</p>
  </section>;
}
