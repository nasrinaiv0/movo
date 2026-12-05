import React,{useState,useRef} from 'react';
import PlayReleasePreflight, {releaseErrorMessage} from './PlayReleasePreflight';
export default function OwnerBranding({payload,request,refresh,error,loading}){
  const [selected,setSelected]=useState(null),[preview,setPreview]=useState(''),[message,setMessage]=useState(''),[busy,setBusy]=useState(false);
  const [target,setTarget]=useState('android'),[plan,setPlan]=useState(null),[confirmed,setConfirmed]=useState(false),[runId,setRunId]=useState(null);
  const running=useRef(false);
  const [preflight,setPreflight]=useState(null);
  const versionError=e=>String(e?.message||'').startsWith('play_')||e?.message==='version_reservations_unavailable';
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
  const resetPlan=()=>{setPlan(null);setConfirmed(false);setRunId(null);};
  const run=async work=>{if(running.current)return;running.current=true;setBusy(true);setMessage('');try{await work();}catch(e){setMessage(releaseErrorMessage(e.message)||'Branding unavailable');}finally{running.current=false;setBusy(false);}};
  const upload=e=>{const file=e.target.files?.[0];e.target.value='';if(!file)return;
    run(async()=>{if(file.type!=='image/png'||file.size>2500000)throw Error('Use a 1024 × 1024 PNG, up to 2.5 MB.');
      const data=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(file);});
      const result=await request({}, {action:'branding_upload',png:String(data).split(',')[1]});
      resetPlan();setSelected({sha:result.sha,stage:'drafts'});setPreview(String(data));setMessage('Draft saved. Inspect previews before approving.');refresh();
    });};
  const inspect=item=>run(async()=>{const result=await request({sha:item.sha,stage:item.stage});resetPlan();setSelected(item);setPreview('data:image/png;base64,'+result.png);});
  const approve=()=>run(async()=>{const result=await request({}, {action:'branding_approve',sha:selected.sha,confirm:true});resetPlan();setSelected({sha:result.sha,stage:'approved'});setMessage('Approved for a future build. No store or installed app changed.');refresh();});
  const copy=()=>run(async()=>{await navigator.clipboard.writeText(selected.sha);setMessage('Build SHA copied. Paste into the protected AAB or iOS workflow.');});
  const useDefault=()=>{resetPlan();setSelected({sha:'',stage:'default'});setTarget('android');setPreview('');setMessage('Repository icon selected.');};
  const checkVersion=()=>run(async()=>{resetPlan();setPreflight(null);try{const result=await request({}, {action:'branding_preflight'});setPreflight({plan:result.plan});if(payload?.playPreflight?.error)await refresh();}catch(e){setPreflight({error:e.message||'play_snapshot_unavailable'});}});
  const prepare=()=>run(async()=>{resetPlan();if(target==='android')setPreflight(null);try{const result=await request({}, {action:'branding_prepare',sha:selected.sha,target});setPlan(result.plan);if(result.plan.target==='android')setPreflight({plan:result.plan});}catch(e){if(target==='android'&&versionError(e))setPreflight({error:e.message});throw e;}});
  const build=()=>run(async()=>{if(!plan||!confirmed)return;resetPlan();if(plan.target==='android')setPreflight(null);try{const result=await request({}, {action:'branding_dispatch',sha:plan.sha,target:plan.target,source:plan.source,...(plan.target==='android'?{versionCode:plan.versionCode}:{}),confirm:true});setRunId(result.runId||null);setMessage('Build requested. Review status in GitHub Actions. No publication requested.');}catch(e){if(plan.target==='android'&&versionError(e))setPreflight({error:e.message});throw e;}});
  const canBuild=selected?.stage==='approved'||selected?.stage==='default';
  return <section className="occ-card occ-branding"><div className="occ-heading"><div><h3>App Icon &amp; Release Manager</h3><p>One master. Versioned drafts. Approved artwork only.</p></div></div>
    <PlayReleasePreflight configuration={payload?.playPreflight} result={preflight} busy={busy} onCheck={checkVersion}/>
    <label className="occ-brand-upload">Upload seasonal master<input type="file" accept="image/png" disabled={busy||!payload} onChange={upload}/><small>1024 × 1024 RGB/RGBA PNG · 2.5 MB maximum</small></label>
    <button type="button" className="occ-small-button" disabled={busy||!payload} onClick={useDefault}>Use repository icon</button>
    {preview&&<><div className="occ-brand-previews">{['Google Play','Android round','iPhone / iPad','Web'].map((name,i)=><figure key={name}><img src={preview} alt={name+' artwork preview'} style={{borderRadius:i===1?'50%':i===2?'23%':'12%'}}/><figcaption>{name}</figcaption></figure>)}</div><p className="occ-chart-note">Mask approximations only; actual generated assets and device screenshots are build evidence.</p></>}
    {selected&&selected.stage!=='default'&&<div className="occ-brand-selection"><code>{selected.sha}</code><p>{selected.stage==='approved'?'Approved version · select an older version to roll back the next build.':'Draft · not eligible for a build.'}</p>{selected.stage==='drafts'?<button type="button" className="occ-small-button" disabled={busy} onClick={approve}>Approve this artwork</button>:<button type="button" className="occ-small-button" disabled={busy} onClick={copy}>Copy build SHA</button>}</div>}
    {canBuild&&<div className="occ-brand-selection"><h3>Prepare build</h3>
      <p>Reviewed main and approved artwork are checked on the server. Android signing still needs protected environment approval. iOS here is unsigned validation.</p>
      <label>Platform<select value={target} onChange={e=>{setTarget(e.target.value);resetPlan();}} disabled={busy||selected.stage==='default'}><option value="android">Android AAB</option><option value="ios">iPhone / iPad validation</option><option value="store">Store icon package (no signing)</option></select></label>
      <button type="button" className="occ-small-button" disabled={busy||!payload?.dispatchReady||(target==='android'&&Boolean(payload?.playPreflight?.error||preflight?.error))} onClick={prepare}>Calculate release parameters</button>
      {target==='android'&&<p>Android uses the verified historical Play floor, optional Google Play snapshot, and private reservations. Missing or stale evidence blocks the request.</p>}
      {plan&&<div className="occ-brand-selection">
        <p>Reviewed main commit</p><code>{plan.source}</code>
        <p>Artwork</p>{plan.sha?<code>{plan.sha}</code>:<p>Repository default</p>}
        {plan.target==='android'&&<><p>Next Play versionCode: <strong>{plan.versionCode}</strong></p><p>Effective verified floor: {plan.playFloor} · {new Date(plan.verifiedAt*1000).toLocaleString()}</p></>}
        <label><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)} disabled={busy}/> Approve these exact parameters; build only, no store upload.</label>
        <button type="button" className="occ-small-button" disabled={busy||!payload?.dispatchReady||!confirmed} onClick={build}>Request build</button>
      </div>}
      {!payload?.dispatchReady&&<p>Build dispatch is disabled until the release administrator configures it.</p>}
      {runId&&<a href={'https://github.com/nasrinaiv0/movo/actions/runs/'+runId} target="_blank" rel="noreferrer">View requested build</a>}
    </div>}
    <h3>Version history</h3>{['approved','drafts'].map(stage=><div key={stage}><h4>{stage==='approved'?'Approved / rollback':'Drafts'}</h4>{(payload?.[stage]||[]).map(item=><button type="button" className="occ-small-button occ-brand-version" disabled={busy} key={item.sha} onClick={()=>inspect(item)}>{item.sha.slice(0,12)}… · {item.createdAt?new Date(item.createdAt).toLocaleDateString():'Undated'}</button>)}{!payload?.[stage]?.length&&<p>No versions available.</p>}</div>)}
    {message&&<p role="status">{message}</p>}<p className="occ-chart-note">Store icon package exports the matching store images without signing or publishing. Upload to the store only after separate release approval. Premium icons are unchanged.</p>
  </section>;
}
