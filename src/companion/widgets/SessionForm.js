import React, { useEffect, useState } from 'react';
import { t as tr } from '../../lib/i18n';
import { usePillGlide } from '../../lib/pillGlide';
import { Toggle } from '../../components/ui';
import Icon from '../../components/Icon';
import Companion, { signFor } from '../Companion';
import { storePersonal } from '../personal';
import { beginSession, minutes, sessionLabels, sessionPacket, sessionTotals } from './session';
import { beginActivity, endActivity, privacyRequired } from './bridge';
import { endTime, sameSession } from './useSession';

function Option({label,value,set,disabled}){
  return <div className="wg-switch"><span>{label}</span>
    <Toggle label={label} checked={value} disabled={disabled} onChange={set}/></div>;
}
const moves={shopping:'wallet',grocery:'shopping',travel:'calendar',event:'dancing',savings:'saving',challenge:'encouraging'};

export default function SessionForm({c,f,reason,retry,s,back,onClose,actorLabel,supported}){
  const [kind,setKind]=useState('shopping');
  const kindRow=usePillGlide(kind);
  const [amount,setAmount]=useState('');
  const [duration,setDuration]=useState(60);
  const [goal,setGoal]=useState('');
  const [live,setLive]=useState(false);
  const [visible,setVisible]=useState(false);
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const labels=sessionLabels();
  const protect=privacyRequired(c)||!!f?.offline;
  const savings=(s?.kind||kind)==='savings';
  const stats=sessionTotals(c,f,s);
  const start=async()=>{
    if(!f||busy||document.hidden||!c.profileCurrent()||s)return;
    setError('');
    let value;
    try {
      value=beginSession(c,f,{kind,amount,minutes:duration,goal,live:live&&supported,hidden:!visible||protect||privacyRequired(c)});
    } catch {setError(tr('Check the amount and try again.'));return;}
    if(!storePersonal(c,'activities',value)){setError(tr('Could not save. Please try again.'));return;}
    setAmount('');
    setVisible(false);
    setLive(false);
    if(!value.live)return;
    setBusy(true);
    const current=()=>sameSession(c,value.id);
    const sign=signFor(c.prefs,c.can('premiumMascots'),c.plan);
    try {
      const ok=await beginActivity(()=>sessionPacket(c,f,value,sign,privacyRequired(c)),()=>current()&&!document.hidden);
      if(!ok&&current())throw new Error('unavailable');
    } catch {
      if(current()){
        storePersonal(c,'activities',{...value,live:false,hidden:true});
        setError(tr('Live Activity unavailable. Follow this session in MOVO.'));
        endActivity().catch(()=>{});
      }
    } finally {setBusy(false);}
  };
  const stop=async()=>{
    if(busy||!sameSession(c,s.id))return;
    setBusy(true);
    setError('');
    try {
      if(s.live)await endActivity();
      if(sameSession(c,s.id)&&!storePersonal(c,'activities',null))throw new Error('storage');
    } catch {setError(tr('Could not save. Please try again.'));}
    finally {setBusy(false);}
  };
  useEffect(()=>{if(protect)setVisible(false);},[protect]);
  const go=()=>{
    if(!c.profileCurrent()||!c.show||document.hidden)return;
    onClose();
    if(savings)c.go('FinancialPlanning',{tab:'goals'});
    else c.blankEntry('expense');
  };
  const mood=stats&&savings&&stats.progress>=100?'celebrate':stats&&!savings&&stats.remaining<0?'encouraging':moves[s?.kind||kind];
  const units=new Intl.NumberFormat(c.lang?.locale||'en-PH',{style:'unit',unit:'minute',unitDisplay:'short'});
  return <>
    <div className="wg-nav">
      <button type="button" onClick={back}><Icon name="back" size={18}/>{tr('Widget gallery')}</button>
      <span dir="auto">{actorLabel||tr('On this device')}</span>
    </div>
    <section className="wg-session">
      <div>
        <span>{s?labels[s.kind]:tr('Spending session')}</span>
        <strong dir="auto">{s?(stats?f.money(savings?Math.max(0,stats.remaining):stats.remaining):'••••'):labels[kind]}</strong>
        {s&&<span>{tr('Remaining')} · {tr('End time')} {endTime(c,s.expires)}</span>}
      </div>
      <Companion prefs={c.prefs} premium={c.can('premiumMascots')} plan={c.plan} action={mood} size={110}/>
      {stats&&<progress aria-label={savings?tr('Saved'):tr('Spent')} max="100" value={stats.progress}/>}
    </section>
    {error&&<p role="alert">{error}</p>}
    {reason==='loading'&&<p role="status">{tr('Please wait…')}</p>}
    {(!f||s&&!stats)&&reason!=='loading'&&<>
      <p role="status">{tr('No data yet')}</p>
      <button type="button" className="secondary-button" onClick={retry}>{tr('Retry')}</button>
    </>}
    {s?<div className="wg-more" aria-live="polite">
      {stats&&<>
        <div><span>{tr('Limit')}</span><b dir="auto">{f.money(s.limit)}</b></div>
        <div><span>{savings?tr('Saved'):tr('Spent')}</span><b dir="auto">{f.money(stats.spent)}</b></div>
        {f.converted&&<small>{tr('Estimate')} · {tr('Exchange rates')} {f.rateDate}</small>}
      </>}
    </div>:<>
      <div className="wg-tabs wg-kinds" ref={kindRow} role="group" aria-label={tr('Spending session')}>
        {Object.entries(labels).map(([key,label])=><button type="button" key={key} aria-pressed={key===kind}
          onClick={()=>{setKind(key);setError('');}}>{label}</button>)}
      </div>
      <div className="wg-controls">
        <label className="wg-field"><span>{savings?tr('Amount'):tr('Limit')} · {c.base}</span>
          <input inputMode="decimal" maxLength={21} value={amount} placeholder="0" onChange={e=>setAmount(e.target.value)}/></label>
        <label className="wg-field"><span>{tr('Duration')}</span>
          <select value={duration} onChange={e=>setDuration(Number(e.target.value))}>
            {minutes.map(n=><option key={n} value={n}>{units.format(n)}</option>)}
          </select>
        </label>
      </div>
      {savings&&<label className="wg-field"><span>{tr('Savings goal')}</span>
        <select value={goal} onChange={e=>setGoal(e.target.value)}>
          <option value="">{tr('Choose a goal')}</option>
          {f?.goals.map(g=><option key={g.id} value={g.id}>{g.name}</option>)}
        </select>
      </label>}
      {supported&&<Option label={tr('Live Activity')} value={live} set={setLive}/>}
      {live&&supported&&<>
        <Option label={tr('Show amounts')} value={visible&&!protect} set={setVisible} disabled={protect}/>
        <p>{protect?tr('Protected accounts always hide widget data.'):
          tr('Anyone who sees this screen can read visible amounts. The system may keep a preview after you hide them.')}</p>
      </>}
    </>}
    <p>{savings?tr('Track the change in goal savings until the session ends or midnight.'):
      tr('Counts new expenses posted for today, including synced entries, until the session ends or midnight.')}</p>
    {s?<div className="wg-actions">
      <button type="button" className="secondary-button" onClick={stop} disabled={busy}>{tr('End session')}</button>
      <button type="button" className="primary-button" onClick={go} disabled={busy||!stats}>
        {savings?tr('Savings goals'):tr('Add transaction')}</button>
    </div>:<button type="button" className="primary-button" disabled={!f||busy||!amount.trim()||(savings&&!goal)} onClick={start}>{tr('Start')}</button>}
  </>;
}
