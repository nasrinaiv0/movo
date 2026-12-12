import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import OwnerSession, { AccessPanel } from './OwnerSession';
import { OwnerBrand, OwnerLandscape } from './OwnerIdentity';
import OwnerNavigation, { MODULES } from './OwnerNavigation';
import Icon from '../components/Icon';
import OwnerWorkBoard from './OwnerWorkBoard';
import OwnerBranding from './OwnerBranding';
import OwnerWithdrawals from './OwnerWithdrawals';
import OwnerSignupChart from './OwnerSignupChart';
import { ActivityChart, CaptureChannels, KpiGrid, PlanMix, kpisReady } from './OwnerAnalytics';
import { apiUrl } from '../lib/platform';
import { PLAN_LABELS } from '../lib/planAccess';
import OwnerExperience from './OwnerExperience';
import OwnerStores, { StoreSummary } from './OwnerStores';
import OwnerSettings from './OwnerSettings';
import { DASHBOARD_LANDINGS, DEFAULTS as CONFIG_DEFAULTS, configValue } from '../lib/appConfigRules';
import './OwnerConsole.css';
import './OwnerStudio.css';


const LANDING_CACHE='movo.owner.landing.v1';
const cachedLanding=()=>{try{const v=localStorage.getItem(LANDING_CACHE);return DASHBOARD_LANDINGS.includes(v)?v:'overview';}catch{return 'overview';}};
const rememberLanding=v=>{try{localStorage.setItem(LANDING_CACHE,v);}catch{/* private mode */}};
const INVALID='—';
const num=(v)=>Number.isFinite(Number(v))&&v!==null?Number(v).toLocaleString('en-US'):INVALID;
const date=(d)=>d?new Date(d).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'}):INVALID;
const mask=(email)=>{const [local,domain]=String(email||'').split('@');return local&&domain?local.slice(0,2)+'•••@'+domain:'Email unavailable';};
const label=(tier)=>Object.hasOwn(PLAN_LABELS,tier)?PLAN_LABELS[tier]:'Not verified';
const planTone=(tier)=>tier==='pro_plus'?'occ-plus-tag':tier==='pro'?'occ-pro-tag':'';
const SOURCE_NAME={store:'App Store / Google Play',trial:'Free month',manual:'Complimentary',referral:'Referral reward',none:'—',not_verified:'Not verified'};
const PLAN_FILTERS=[['all','All'],...Object.entries(PLAN_LABELS),['trial','Free month']];
async function api(session,view,params={},action) {
  const query=new URLSearchParams({view,...params});
  const response=await fetch(apiUrl('/api/owner?'+query.toString()), {
    method:action?'POST':'GET',
    headers:{Authorization:'Bearer '+session.access_token,...(action?{'Content-Type':'application/json'}:{})},
    ...(action?{body:JSON.stringify(action)}:{}),
    cache:'no-store',credentials:'same-origin'
  });
  const body=await response.json().catch(()=>null);
  if(!response.ok)throw Object.assign(new Error(body?.error||'owner_data_unavailable'),{status:response.status});
  if(!body || typeof body!=='object' || Array.isArray(body) || !Object.keys(body).length || body.error)throw new Error('invalid_response');
  return body;
}
function Surface({children,className=''}) {return <section className={'occ-card '+className}>{children}</section>;}
function Stat({title,value,sub,accent}) {return <Surface className="occ-stat"><div className="occ-stat-top"><span>{title}</span><span className={'occ-stat-dot'+(accent?' occ-dot-green':'')}/></div><div className="occ-stat-number">{value}</div><small>{sub}</small></Surface>;}
function Bars({metrics}) {
  const points=[[PLAN_LABELS.pro,metrics?.pro?.value],[PLAN_LABELS.pro_plus,metrics?.plus?.value],['Subscriptions',metrics?.subscriptions?.value],['Manual grants',metrics?.grants?.value]];
  const has=points.some(([,n])=>typeof n==='number');
  const max=Math.max(1,...points.map(([,n])=>typeof n==='number'?n:0));
  return <Surface className="occ-chart"><div className="occ-heading"><div><h3>Entitlements overview</h3><p>Current database records, not revenue</p></div><span className="occ-chip">Verified counts</span></div>
    {has?<div className="occ-bar-list">{points.map(([title,n])=><div className="occ-bar-item" key={title}>
      <div className="occ-bar-label"><span>{title}</span><strong>{num(n)}</strong></div><div className="occ-track"><span style={{width:(typeof n==='number'?(n/max*100):0)+'%'}}/></div>
    </div>)}</div>:<Empty title="No reliable metrics" desc="Connect and verify the production database to show real counts."/>}
    <p className="occ-chart-note">Store entitlements can include expired records and multiple renewals. They are not unique paying customers.</p>
  </Surface>;
}
function Empty({title,desc}) {return <div className="occ-empty"><div className="occ-empty-glyph"><Icon name="layers" size={24}/></div><strong>{title}</strong><p>{desc}</p></div>;}
function Tag({children,tone=''}) {return <span className={'occ-tag '+tone}>{children}</span>;}
function GrantForm({userId,request,onDone}) {
  const [tier,setTier]=useState('pro');
  const [days,setDays]=useState(30);
  const [custom,setCustom]=useState(false);
  const [reason,setReason]=useState('');
  const [confirmed,setConfirmed]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  async function submit(e) {
    e.preventDefault();if(!confirmed||busy)return;
    setBusy(true);setError('');
    try{await request('grants',{}, {action:'grant',userId,tier,days:Number(days),reason});
      onDone('Complimentary access granted and recorded in the audit log.');
    }catch(e){setError(e.message);}finally{setBusy(false);}
  }
  return <form className="occ-grant-form" onSubmit={submit}>
    <div className="occ-grant-fields"><label>Plan<select value={tier} onChange={e=>setTier(e.target.value)}><option value="pro">{PLAN_LABELS.pro}</option><option value="pro_plus">{PLAN_LABELS.pro_plus}</option></select></label>
    <label>Duration<select value={custom?'custom':days} onChange={e=>{if(e.target.value==='custom'){setCustom(true);}else{setCustom(false);setDays(Number(e.target.value));}}}><option value="7">7 days</option><option value="30">30 days</option><option value="90">90 days</option><option value="180">180 days</option><option value="365">365 days</option><option value="custom">Custom…</option></select></label>
    {custom&&<label>Days (1–366)<input type="number" inputMode="numeric" min={1} max={366} step={1} value={days} onChange={e=>setDays(Math.round(Number(e.target.value)))}/></label>}</div>
    <label>Reason (audit log)<input required minLength={5} maxLength={300} value={reason} onChange={e=>setReason(e.target.value)} placeholder="Complimentary support grant"/></label>
    <label className="occ-check"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/> I verified this user's identity and approve the complimentary grant.</label>
    {error&&<p className="occ-alert" role="alert">{error}</p>}
    <button type="submit" className="occ-primary" disabled={!confirmed||reason.trim().length<5||busy||!Number.isInteger(days)||days<1||days>366}>{busy?'Saving…':'Confirm and grant access'}</button>
  </form>;
}
export function AIModerationQueue({session, request = (...args) => api(session,...args), reports, refresh, nextCursor=null}) {
  const [page,setPage]=useState(null);
  const visible=page?.reports??reports;
  const cursor=page?page.nextCursor:nextCursor;
  const [detail,setDetail]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const generation=React.useRef(0), lock=React.useRef(false);
  useEffect(()=>()=>{generation.current++;},[]);
  useEffect(()=>{generation.current++;lock.current=false;setBusy(false);setPage(null);setDetail(null);setError('');},[reports,session?.user?.id]);
  async function loadPage(after){
    if(lock.current)return;
    lock.current=true;const epoch=++generation.current;setBusy(true);setError('');setDetail(null);
    try{
      const data=await request('support',{}, {action:'ai_moderation_page',cursor:after});
      if(epoch===generation.current)setPage({reports:data.reports,nextCursor:data.nextCursor,after});
    }catch{if(epoch===generation.current)setError('Page unavailable. Return to the first page or retry.');}
    finally{if(epoch===generation.current){lock.current=false;setBusy(false);}}
  }
  async function actOn(reportId,decision,expectedStatus){
    if(lock.current)return;
    lock.current=true;const epoch=++generation.current;setBusy(true);setError('');
    try{
      const data=await request('support',{}, {action:'ai_moderation',reportId,decision,expectedStatus});
      if(epoch!==generation.current)return;
      if(decision==='inspect')setDetail(data);else{setDetail(null);setPage(null);refresh();}
    }catch{if(epoch===generation.current){setDetail(null);setError('Moderation request failed. Refresh and retry.');}}
    finally{if(epoch===generation.current){lock.current=false;setBusy(false);}}
  }
  return <Surface className="occ-ai-moderation">
    <div className="occ-heading"><div><h3>AI safety review</h3><p>Restricted review of reported responses. No financial context or prompt is copied into the queue.</p></div><Tag>Restricted</Tag></div>
    {error&&<p role="alert">{error}</p>}
    {!visible.length?<p>No pending AI reports.</p>:<div className="occ-ai-report-list">{visible.map(report=><div key={report.id} className="occ-ai-report-row"><div><strong className="occ-ai-report-reason">{report.reason}</strong><small><span className="occ-ai-report-status" data-status={report.status}>{report.status}</span> · {date(report.created_at)}</small></div><button type="button" disabled={busy} onClick={()=>{setDetail(null);actOn(report.id,'inspect',null);}}>Review response</button></div>)}</div>}
    {(page||cursor)&&<nav className="occ-ai-report-pagination" aria-label="Moderation report pages">
      <span role="status" aria-live="polite">{visible.length} {visible.length===1?'report':'reports'} on this page</span>
      {(page?.after||error)&&<button type="button" disabled={busy} onClick={()=>loadPage(null)}>First page</button>}
      {cursor&&<button type="button" disabled={busy} onClick={()=>loadPage(cursor)}>Next page</button>}
    </nav>}
    {detail&&<section className="occ-ai-report-detail" aria-label="Reported AI response"><h4>Reported response</h4><p dir="auto">{detail.response}</p><div className="occ-ai-report-actions">
      {['reviewed','dismissed','escalated'].filter(v=>v!==detail.status).map(decision=><button type="button" key={decision} disabled={busy} onClick={()=>actOn(detail.id,decision,detail.status)}>{{reviewed:'Mark reviewed',dismissed:'Dismiss report',escalated:'Escalate report'}[decision]}</button>)}
      <button type="button" disabled={busy} onClick={()=>setDetail(null)}>Close</button>
    </div></section>}
    <p role="status">{busy?'Processing review…':''}</p>
  </Surface>;
}
function OwnerContent({session,deny,signOut}) {
  const [view,setView]=useState(cachedLanding);
  const [payload,setPayload]=useState(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [authorized,setAuthorized]=useState(false);
  const [selected,setSelected]=useState('');
  const [search,setSearch]=useState('');
  const [page,setPage]=useState(1);
  const [banner,setBanner]=useState('');
  const [revoke,setRevoke]=useState(null);
  const [reason,setReason]=useState('');
  const [revokeConfirm,setRevokeConfirm]=useState(false);
  const hasAccess = useRef(false);
  const editor = useRef(null);
  const trigger = useRef(null);
  const heading = useRef(null);
  const pendingFocus = useRef(false);
  const activeRead = useRef(0);
  const searchRequest = useRef(0);
  const [dashboard,setDashboard]=useState(CONFIG_DEFAULTS.owner_dashboard);
  const [found,setFound]=useState(null);
  const [searching,setSearching]=useState(false);
  const request = useCallback(async (...args) => {
    try { return await api(session, ...args); }
    catch (e) {
      if (e.status === 401) deny(session, 'expired');
      if (e.status === 403 && e.message === 'not_owner') deny(session, 'denied');
      if (e.status === 403 && e.message === 'mfa_required') deny(session, 'mfa');
      throw e;
    }
  }, [session, deny]);
  const reload = useCallback(async () => {
    const read = ++activeRead.current;
    setBusy(true);
    setError('');
    try {
      const result = await request(view, view === 'users' ? { page } : {});
      if (read !== activeRead.current) return;
      setPayload(result);
      hasAccess.current = true;
      setAuthorized(true);
      const saved = result.dashboard?.settings?.owner_dashboard?.value;
      if (saved) {
        const next = configValue('owner_dashboard', saved);
        setDashboard(next);
        rememberLanding(next.landing);
      }
    } catch (e) {
      if (read !== activeRead.current) return;
      if (e.status === 401 || (e.status === 403 && ['not_owner', 'mfa_required'].includes(e.message))) return;
      if (e.status === 403) deny(session, 'denied');
      else if (!hasAccess.current && view !== 'overview' && (!e.status || e.status >= 500)) {
        // A saved landing module can have an outage of its own. The server
        // must still approve the fallback before any console controls mount.
        setBanner('Your start page is unavailable. Showing Overview instead.');
        setView('overview');
      } else if (!hasAccess.current) deny(session, 'unavailable');
      else setError('Check your connection and try again.');
    } finally {
      if (read === activeRead.current) setBusy(false);
    }
  }, [request, view, page, deny, session]);
  useEffect(() => {
    reload();
    const invalidateRequests = () => { activeRead.current++; searchRequest.current++; };
    return invalidateRequests;
  }, [reload]);
  useEffect(() => {
    if (pendingFocus.current) {
      pendingFocus.current = false;
      heading.current?.focus({ preventScroll: true });
      document.scrollingElement?.scrollTo?.(0, 0);
    }
  }, [view]);
  useEffect(() => {
    if (selected || revoke) editor.current?.focus();
    else if (trigger.current) {
      trigger.current.focus();
      trigger.current = null;
    }
  }, [selected, revoke]);
  // Automatic refresh (Owner Settings), only while the console is visible.
  useEffect(()=>{
    if(!dashboard.refreshMinutes)return undefined;
    const timer=window.setInterval(()=>{if(document.visibilityState==='visible')reload();},dashboard.refreshMinutes*60000);
    return ()=>window.clearInterval(timer);
  },[dashboard.refreshMinutes,reload]);
  const open = id => {
    if (id === view) { heading.current?.focus(); return; }
    activeRead.current++;
    searchRequest.current++;
    pendingFocus.current = true;
    setSelected(''); setRevoke(null); setSearch(''); setBanner(''); setFound(null);
    setSearching(false); setError(''); setPayload(null); setView(id); setPage(1);
  };
  const searchAll=async()=>{
    const q=search.trim();if(q.length<3||searching)return;
    const current = ++searchRequest.current;
    setSearching(true);setError('');
    try{const result=await request('users',{}, {action:'users_search',query:q});if(current===searchRequest.current)setFound(result.users||[]);}
    catch(e){if(current===searchRequest.current)setError(e.message==='invalid_search'?'Type at least 3 characters of an email address, or a full user ID':e.message);}
    finally{if(current===searchRequest.current)setSearching(false);}
  };
  const title=MODULES.find(m=>m[0]===view)||MODULES[0];
  const metrics=payload?.metrics||{};
  const [planFilter,setPlanFilter]=useState('all');
  const users=useMemo(()=>((found||payload?.users||[]).filter(u=>found||(u.email+' '+u.id).toLowerCase().includes(search.toLowerCase()))
    .filter(u=>planFilter==='all'||(planFilter==='trial'?u.planSource==='trial':u.plan===planFilter))),[payload,search,planFilter,found]);
  const grantUser=(found||payload?.users||[]).find(u=>u.id===selected);
  if (!authorized) return <AccessPanel stage="checking" />;
  return <div className="occ-layout">
    <OwnerNavigation view={view} open={open} />
    <div className="occ-main">
      <OwnerLandscape />
      <header className="occ-header">
        <div className="occ-header-left">
          <OwnerBrand />
          <span className="occ-breadcrumb"><Icon name={title[2]} size={18}/>{title[4]}</span>
        </div>
        <div className="occ-header-right">
          <span className="occ-status"><Icon name="shield" size={17}/>Owner verified</span>
          <button type="button" className="occ-icon-button" title="Refresh data" aria-label="Refresh data" disabled={busy} onClick={reload}><Icon name="refresh"/></button>
          <button type="button" className="occ-icon-button" title="Sign out on this device" aria-label="Sign out" onClick={signOut}><Icon name="logout"/></button>
        </div>
      </header>
      <main className="occ-content" key={view}>
        <div className="occ-page-heading">
          <div><h1 ref={heading} tabIndex={-1}>{title[1]}</h1><p>{title[3]}</p></div>
          {busy && <span className="occ-page-meta" role="status">{payload ? 'Refreshing…' : 'Loading…'}</span>}
        </div>
    {banner&&<div className="occ-success" role="status">{banner}<button onClick={()=>setBanner('')} aria-label="Dismiss notification"><Icon name="close" size={16}/></button></div>}
    {error&&view!=='branding'&&<div className="occ-alert" role="alert">This module cannot be loaded: {error}. No changes were made. <button type="button" onClick={reload}>Retry</button></div>}
    {payload && <>
    {view==='overview'&&payload&&<div className="occ-overview-tools"><span>{dashboard.cards.length} of 6 cards · {dashboard.refreshMinutes?`refreshes every ${dashboard.refreshMinutes} min`:'refresh by hand'}</span><button type="button" className="occ-small-button" onClick={()=>open('settings')}><Icon name="sliders" size={16}/>Customize Overview</button></div>}
    {view==='overview'&&payload&&<div className="occ-overview-grid">{dashboard.cards.map(card=>{
      const k=kpisReady(payload?.kpis)?payload.kpis.data:null;
      if(card==='stores')return <Surface key={card} className="occ-span-all"><div className="occ-heading"><div><h3>Downloads &amp; reviews</h3><p>Latest figures you entered from App Store Connect and Play Console</p></div><button type="button" className="occ-small-button" onClick={()=>open('stores')}>Open</button></div>
        {payload?.stores?.status==='unavailable'?<p className="occ-chart-note">Store figures are unavailable until migration 20261204090000_owner_app_studio.sql is applied.</p>:<StoreSummary rows={payload?.stores?.rows||[]} compact/>}</Surface>;
      if(card==='signups')return <div key={card} className="occ-overview-cell"><OwnerSignupChart series={payload?.signupSeries}/></div>;
      if(!k)return null;
      if(card==='kpis')return <div key={card} className="occ-span-all"><KpiGrid kpis={payload.kpis}/></div>;
      if(card==='activity')return <div key={card} className="occ-span-all"><ActivityChart daily={k.daily}/></div>;
      if(card==='plans')return <div key={card} className="occ-overview-cell"><PlanMix plans={k.plans} trials={k.trials}/></div>;
      if(card==='channels')return <div key={card} className="occ-overview-cell"><CaptureChannels sources={k.sources} activity={k.activity}/></div>;
      return null;
    })}{!dashboard.cards.length&&<Surface className="occ-span-all"><Empty title="Overview is empty" desc="All cards are hidden. Choose cards in Owner Settings."/></Surface>}</div>}
    {view==='overview'&&kpisReady(payload?.kpis)&&<p className="occ-chart-note">Counts from the database as of {payload.kpis.data.generatedAt?new Date(payload.kpis.data.generatedAt).toLocaleString('en-US'):'now'}. Revenue, refunds and store settlements are not connected and are never estimated.</p>}
    {view==='analytics'&&kpisReady(payload?.kpis)&&<>
      <KpiGrid kpis={payload.kpis}/>
      <div className="occ-two-col"><ActivityChart daily={payload.kpis.data.daily}/><PlanMix plans={payload.kpis.data.plans} trials={payload.kpis.data.trials}/></div>
      <div className="occ-two-col"><OwnerSignupChart series={payload?.signupSeries}/><CaptureChannels sources={payload.kpis.data.sources} activity={payload.kpis.data.activity}/></div>
      <p className="occ-chart-note">Counts from the database as of {payload.kpis.data.generatedAt?new Date(payload.kpis.data.generatedAt).toLocaleString('en-US'):'now'}. Revenue, refunds and store settlements are not connected and are never estimated.</p>
    </>}
    {(view==='overview'||view==='analytics')&&payload&&!kpisReady(payload?.kpis)&&<div className="occ-alert" role="status">Live analytics are unavailable: apply migration 20261109140000_owner_analytics_kpis.sql, then refresh. Showing stored record counts only.</div>}
    {(view==='billing'||((view==='overview'||view==='analytics')&&payload&&!kpisReady(payload?.kpis)))&&<><div className="occ-stats">
      <Stat title="Financial accounts" value={num(metrics.accounts?.value)} sub="Database records" accent/>
      <Stat title="Transactions" value={num(metrics.transactions?.value)} sub="Recorded entries"/>
      <Stat title="Store entitlement records" value={num(metrics.subscriptions?.value)} sub="Not unique subscribers"/>
      <Stat title="Complimentary grants" value={num(metrics.grants?.value)} sub="Includes expired grants"/>
    </div>{view!=='billing'&&<OwnerSignupChart series={payload?.signupSeries}/>}<div className="occ-two-col"><Bars metrics={metrics}/><Surface><div className="occ-heading"><div><h3>Business intelligence</h3><p>Connection integrity</p></div><Tag>Read only</Tag></div>
      <div className="occ-health-rows">{[['Revenue and settlements','Not connected'],['User retention cohorts','Not connected'],['Trial conversions','Not connected'],['Refunds and chargebacks','Not connected'],['Database counts',metrics.accounts?.status==='verified'?'Verified':'Unavailable']].map(([a,b])=><div className="occ-health-row" key={a}><span>{a}</span><Tag tone={b==='Verified'?'occ-good':''}>{b}</Tag></div>)}</div>
    </Surface></div>{view==='billing'&&payload?.storeReadiness&&<Surface><div className="occ-heading"><div><h3>Store checkout readiness</h3><p>Whether the server lets the iPhone and Android apps sell subscriptions · setting names only, never values</p></div><Tag>Read only</Tag></div><div className="occ-table-scroll"><table className="occ-records"><thead><tr><th scope="col">Store</th><th scope="col">Checkout</th><th scope="col">Settings to fix in Vercel</th></tr></thead><tbody>{[['apple','App Store (iPhone)'],['google','Google Play (Android)']].map(([key,name])=>{const r=payload.storeReadiness[key]||{};return <tr key={key}><td data-label="Store"><strong>{name}</strong></td><td data-label="Checkout"><Tag tone={r.enabled?'occ-good':''}>{r.enabled?'Ready':r.switchedOn?'Blocked':'Switched off'}</Tag></td><td data-label="Settings to fix in Vercel">{(r.settingsToFix||[]).length?(r.settingsToFix||[]).join(', '):(r.switchedOn?'None':'MOVO_STORE_BILLING_ENABLED')}</td></tr>;})}</tbody></table></div></Surface>}{view==='billing'&&<Surface><div className="occ-heading"><div><h3>Store verification records</h3><p>Latest 100 Apple and Google purchase verifications · not settled revenue</p></div><Tag>Read only</Tag></div><div className="occ-table-scroll"><table className="occ-records"><thead><tr><th scope="col">Account</th><th scope="col">Platform</th><th scope="col">Tier</th><th scope="col">Status</th><th scope="col">Expires</th></tr></thead><tbody>{(payload?.storeRecords||[]).map(record=><tr key={record.id}><td data-label="Account"><strong>{record.user_id?.slice(0,8)}…</strong></td><td data-label="Platform">{record.platform==='apple'?'Apple':record.platform==='google'?'Google':'Unknown'}</td><td data-label="Tier">{label(record.tier)}</td><td data-label="Status"><Tag tone={record.status==='active'?'occ-good':''}>{record.status}</Tag></td><td data-label="Expires">{date(record.expires_at)}</td></tr>)}{!(payload?.storeRecords||[]).length&&<tr><td colSpan={5}><Empty title="No store verification records" desc="No verified store rows are available to this account."/></td></tr>}</tbody></table></div><p className="occ-chart-note">Actual App Store and Google Play revenue must come from verified settlement feeds. No estimated earnings or invented balances are displayed.</p></Surface>}</>}
    {view==='billing'&&Array.isArray(payload?.storeCatalog)&&<Surface><div className="occ-heading"><div><h3>Expected subscription catalogue</h3><p>Repository product IDs and base plans · recent verification history only, not live store availability</p></div><Tag>Read only</Tag></div><div className="occ-table-scroll"><table className="occ-records"><thead><tr><th scope="col">Product ID</th><th scope="col">Play base plan</th><th scope="col">Apple</th><th scope="col">Google</th></tr></thead><tbody>{payload.storeCatalog.map(product=><tr key={product.productId}><td data-label="Product ID">{product.productId}</td><td data-label="Play base plan">{product.basePlanId}</td><td data-label="Apple"><Tag tone={product.appleSeen?'occ-good':''}>{product.appleSeen?'Seen':'Not observed'}</Tag></td><td data-label="Google"><Tag tone={product.googleSeen?'occ-good':''}>{product.googleSeen?'Seen':'Not observed'}</Tag></td></tr>)}</tbody></table></div><p className="occ-chart-note">Seen means a matching record among the latest 100 verifications, not a currently purchasable offer. Confirm all four products in both store consoles and on a store-installed device.</p></Surface>}
    {view==='users'&&<><Surface><div className="occ-heading"><div><h3>User directory</h3><p>Verified account identities · {payload?.total??'Unknown'} total returned by Auth provider</p></div><Tag>50 per page</Tag></div>
      <div className="occ-toolbar"><form className="occ-user-search" onSubmit={e=>{e.preventDefault();searchAll();}}><label className="occ-search"><Icon name="search" size={17}/><input aria-label="Search users" value={search} onChange={e=>{searchRequest.current++;setSearching(false);setSearch(e.target.value);if(found)setFound(null);}} placeholder="Email or user ID"/></label><button type="submit" className="occ-small-button" disabled={search.trim().length<3||searching}>{searching?'Searching…':'Search all accounts'}</button></form>
      <div className="occ-segmented" role="group" aria-label="Filter by plan">{PLAN_FILTERS.map(([id,name])=><button type="button" key={id} aria-pressed={planFilter===id} className={planFilter===id?'selected':''} onClick={()=>setPlanFilter(id)}>{name}</button>)}</div></div>
      {found&&<p className="occ-search-note" role="status">{found.length} {found.length===1?'account matches':'accounts match'} “{search.trim()}” across all pages{found.length>=20?' (first 20)':''}. <button type="button" className="occ-text-button" onClick={()=>{setFound(null);setSearch('');}}>Clear search</button></p>}
      {!found&&search.trim()&&<p className="occ-search-note">Filtering this page. Press Enter or “Search all accounts” to search every account.</p>}
      {payload?.plans==='partial'&&<p className="occ-chart-note" role="note">Plans shown from store and complimentary records only; free months and referral rewards appear once the analytics migration is applied.</p>}
      <div className="occ-table-scroll"><table className="occ-records"><thead><tr><th scope="col">User</th><th scope="col">Verification</th><th scope="col">Plan</th><th scope="col">Joined</th><th scope="col">Last sign-in</th><th scope="col">Manage</th></tr></thead><tbody>
        {users.map(u=><tr key={u.id}><td data-label="User"><strong>{mask(u.email)}</strong><small title={u.id}>{u.id.slice(0,8)}…</small></td><td data-label="Verification"><Tag tone={u.verified?'occ-good':''}>{u.verified?'Verified':'Pending'}</Tag></td><td data-label="Plan"><Tag tone={planTone(u.plan)}>{label(u.plan)}</Tag><small>{SOURCE_NAME[u.planSource]||u.planSource}{u.planExpiresAt?' · until '+date(u.planExpiresAt):''}</small></td><td data-label="Joined">{date(u.createdAt)}</td><td data-label="Last sign-in">{date(u.lastSignIn)}</td><td data-label="Manage"><button className="occ-small-button" onClick={event=>{trigger.current=event.currentTarget;setSelected(selected===u.id?'':u.id);}} disabled={!u.verified}>{selected===u.id?'Close':'Manage'}</button></td></tr>)}
        {!users.length&&<tr><td colSpan={6}><Empty title="No users on this page" desc="Try another search or page. User data is not fabricated."/></td></tr>}
      </tbody></table></div>{!found&&<div className="occ-pagination"><button disabled={busy||page===1} onClick={()=>setPage(n=>n-1)}>Previous</button><span>Page {page}</span><button disabled={busy||(payload?.users||[]).length<50} onClick={()=>setPage(n=>n+1)}>Next</button></div>}</Surface>
      {selected&&grantUser&&<Surface className="occ-edit"><div className="occ-heading"><div><h3 ref={editor} tabIndex={-1}>Grant complimentary access</h3><p>For {mask(grantUser.email)} · {grantUser.id}</p></div><button className="occ-icon-button" aria-label="Close grant form" onClick={()=>setSelected('')}><Icon name="close"/></button></div>
        <GrantForm key={selected} userId={selected} request={request} onDone={msg=>{setSelected('');setBanner(msg);reload();}}/></Surface>}</>}
    {view==='grants'&&<Surface><div className="occ-heading"><div><h3>Manual entitlement ledger</h3><p>Revocable, expiring complimentary access</p></div><Tag>Latest 100 grants</Tag></div><div className="occ-table-scroll"><table className="occ-records"><thead><tr><th scope="col">Recipient</th><th scope="col">Plan</th><th scope="col">Expiry</th><th scope="col">Status</th><th scope="col">Action</th></tr></thead><tbody>
      {(payload?.grants||[]).map(g=><tr key={g.id}><td data-label="Recipient"><strong>{g.user_id.slice(0,8)}…</strong><small title={g.id}>Grant {g.id.slice(0,8)}…</small></td><td data-label="Plan">{label(g.tier)}</td><td data-label="Expiry">{date(g.expires_at)}</td><td data-label="Status"><Tag tone={!g.revoked_at&&Date.parse(g.expires_at)>Date.now()?'occ-good':''}>{g.revoked_at?'Revoked':Date.parse(g.expires_at)<=Date.now()?'Expired':'Active'}</Tag></td><td data-label="Action"><button className="occ-small-button" disabled={!!g.revoked_at} onClick={event=>{trigger.current=event.currentTarget;setRevoke(g);setReason('');setRevokeConfirm(false);}}>{g.revoked_at?'Closed':'Revoke'}</button></td></tr>)}
      {!(payload?.grants||[]).length&&<tr><td colSpan={5}><Empty title="No manual grants found" desc="Grant access from Users after verifying the account."/></td></tr>}
    </tbody></table></div></Surface>}
    {view==='grants'&&revoke&&<Surface className="occ-edit"><div className="occ-heading"><div><h3 ref={editor} tabIndex={-1}>Revoke complimentary access</h3><p>{label(revoke.tier)} · {revoke.user_id}</p></div><button className="occ-icon-button" onClick={()=>setRevoke(null)} aria-label="Close revoke form"><Icon name="close"/></button></div>
      <form className="occ-grant-form" onSubmit={async e=>{e.preventDefault();try{const result=await request('grants',{}, {action:'revoke',userId:revoke.user_id,grantId:revoke.id,reason});setBanner(result.ok?'Grant revoked and audited.':'Grant already revoked.');setRevoke(null);reload();}catch(e){setError(e.message);}}}>
        <label>Reason<input value={reason} minLength={5} maxLength={300} required placeholder="Reason for revocation" onChange={e=>setReason(e.target.value)}/></label><label className="occ-check"><input type="checkbox" checked={revokeConfirm} onChange={e=>setRevokeConfirm(e.target.checked)}/> I confirm this specific grant should be revoked.</label><button className="occ-danger" disabled={!revokeConfirm||reason.trim().length<5}>Confirm revocation</button></form></Surface>}
    {view==='security'&&<Surface><div className="occ-heading"><div><h3>Owner audit trail</h3><p>Recent privileged changes from the database</p></div><Tag>Immutable entries</Tag></div><div className="occ-table-scroll"><table className="occ-records"><thead><tr><th scope="col">Action</th><th scope="col">Actor</th><th scope="col">Recipient</th><th scope="col">Timestamp</th><th scope="col">Details</th></tr></thead><tbody>{(payload?.events||[]).map(e=><tr key={e.id}><td data-label="Action"><Tag>{e.action}</Tag></td><td data-label="Actor">{e.actor_user_id?.slice(0,8)}…</td><td data-label="Recipient">{e.target_user_id?.slice(0,8)}…</td><td data-label="Timestamp">{date(e.created_at)}</td><td data-label="Details"><small>{String(e.details?.reason||'—').slice(0,100)}</small></td></tr>)}{!(payload?.events||[]).length&&<tr><td colSpan={5}><Empty title="No privileged actions" desc="Grants and revocations will appear here after the audit migration is applied."/></td></tr>}</tbody></table></div></Surface>}
    {view==='health'&&<div className="occ-two-col"><Surface><h3>Backend reachability</h3><div className="occ-health-rows">{[['Admin API',payload?.server||'Unavailable'],['Supabase',payload?.database||'Unavailable'],['Schema verification','Requires verification'],['Deployment feed','Not connected']].map(([k,v])=><div key={k} className="occ-health-row"><span>{k}</span><Tag tone={v==='reachable'?'occ-good':''}>{v}</Tag></div>)}</div></Surface><Surface><h3>Operational safeguards</h3><p>Owner actions require signed-in identity, verified MFA, allowlisted UID, scoped RPC permissions, and immutable audit records.</p><Tag>Fail closed</Tag></Surface></div>}
    {['sync','support','compliance','promotions'].includes(view)&&<Surface className="occ-integration-note"><div className="occ-heading"><div><h3>Integration status</h3><p>Owner workflow is available; external provider telemetry is not yet connected.</p></div><Tag>Provider pending</Tag></div><p>Track operational tasks below. These records do not automatically change MOVO subscriptions, customer records, app-store listings or production flags.</p></Surface>}
    {view==='support'&&payload?.aiModerationAvailable&&<AIModerationQueue session={session} request={request} reports={payload.aiReports||[]} nextCursor={payload.aiNextCursor||null} refresh={reload}/>}
    {view==='support'&&payload?.reportsAvailable&&<Surface>
      <div className="occ-heading"><div><h3>Friends reports</h3><p>Latest reports submitted by MOVO members.</p></div><Tag>Owner only</Tag></div>
      {payload.reports.length ? <div className="occ-table-scroll"><table className="occ-records"><thead><tr><th scope="col">Report</th><th scope="col">Reported account</th><th scope="col">Received</th></tr></thead><tbody>
        {payload.reports.map(item=><tr key={item.id}><td data-label="Report">{item.reason==='summary'?'Shared summary':'Friend request'}</td><td data-label="Reported account"><code>{item.reported}</code></td><td data-label="Received">{date(item.created_at)}</td></tr>)}
      </tbody></table></div> : <p>No Friends reports received.</p>}
    </Surface>}
    {['sync','support','compliance','promotions','settings','health'].includes(view)&&payload?.items&&
      <OwnerWorkBoard key={view} area={view} items={payload.items} action={action=>request(view,{},action)}
        onChanged={notice=>{setBanner(notice);reload();}}/>}
    {view==='experience'&&<OwnerExperience payload={payload} request={action=>request('experience',{},action)} refresh={reload} readRelease={()=>request('web_release')}/>}
    {view==='stores'&&<OwnerStores payload={payload} request={action=>request('stores',{},action)} refresh={reload}/>}
    {view==='settings'&&payload&&<OwnerSettings setting={payload?.dashboard?.settings?.owner_dashboard} request={action=>request('settings',{},action)} onSaved={next=>{setDashboard(next);rememberLanding(next.landing);setBanner('Console settings saved.');reload();}}/>}
    {view==='withdrawals'&&<OwnerWithdrawals payload={payload} actor={session.user.id} request={(params,action)=>request('withdrawals',params,action)} refresh={reload}/>}
    {view==='branding'&&<OwnerBranding payload={payload} error={error} loading={busy} request={(params,action)=>request('branding',params,action)} refresh={reload}/>}
    </>}
    {!payload && error && view==='branding' && <div role="alert" className="occ-alert">Branding could not load. <button onClick={reload}>Retry</button></div>}
    <footer className="occ-footer">MOVO Owner Console</footer>
    </main></div></div>;
}
export default function OwnerConsole() {
  return <div className="occ-root">
    <OwnerSession>{(session, deny, signOut, instance) =>
      <OwnerContent key={instance} session={session} deny={deny} signOut={signOut}/>
    }</OwnerSession>
  </div>;
}
