import React, { useState } from 'react';
import { t as tr } from '../../lib/i18n';
import Icon from '../../components/Icon';
import { usePersonal, storePersonal } from '../personal';
import { currentFrame } from '../widgets/packet';
import { journey, makeKey, types, updateJourney } from '../finance/routes';
import { monthDate } from '../finance/assumptions';
import { Data, Hero, Input, Select, calc, dateText, optional, pct, read, textOf, useFields } from './ui';

const names=()=>[tr('Education'),tr('Graduation'),tr('Travel'),tr('Wedding'),tr('Starting a family'),
  tr('Vehicle'),tr('Home purchase'),tr('Starting a business'),tr('Emergency fund'),tr('Retirement'),
  tr('Financial independence'),tr('Custom')];
const icons=['book','star','plane','gift','userPlus','car','home','briefcase','shield','sun','spark','target'];

function Editor({c,f,row,rows,save,close}) {
  const [ask,confirm]=useState(false);
  const create=!row;
  const custom=create||row.key.startsWith('custom/');
  const choices=names();
  const {values:v,bind}=useFields(()=>({...row,kind:row?.kind||'custom',after:row?.after||'',
    target:textOf(row?.target,f.code),saved:textOf(row?.saved,f.code),
    slow:textOf(row?.slow||null,f.code),fast:textOf(row?.fast||null,f.code)}));
  const submit=e=>{
    e.preventDefault();
    save(()=>{
      const slow=optional(v.slow,f,c)??0,fast=optional(v.fast,f,c)??slow;
      return {key:row?.key||makeKey(),code:f.code,kind:v.kind,slow,fast,after:v.after,
        ...(custom?{name:v.name,target:read(v.target,f,c),saved:optional(v.saved,f,c)??0,due:v.due}: {})};
    });
  };
  return <form className="lab-stack" onSubmit={submit}>
    <h3 dir="auto">{row?.name||tr('Add milestone')}</h3>
    <Select label={tr('Type')} options={types.map((key,i)=>[key,choices[i]])} {...bind('kind')}/>
    {custom&&<>
      <Input kind="text" label={tr('Name')} {...bind('name')} maxLength={80} required/>
      <div className="lab-grid">
        <Input label={tr('Target amount')} {...bind('target')} required/>
        <Input label={tr('Saved')} {...bind('saved')} hint="0"/>
      </div>
      <Input label={tr('Target date')} kind="date" {...bind('due')}/>
    </>}
    <div className="lab-grid">
      <Input label={tr('Monthly minimum')} {...bind('slow')} hint="0"/>
      <Input label={tr('Monthly maximum')} {...bind('fast')} hint={v.slow||'0'}/>
    </div>
    <Select label={tr('Start after')} options={[[ '',tr('None')],...rows.filter(r=>r.key!==row?.key)
      .map(r=>[r.key,r.name])]} {...bind('after')}/>
    <p>{tr('The first deposit is due in one month, or one month after the prior milestone.')}</p>
    <div className="lab-actions">
      <button type="button" className="secondary-button" onClick={close}>{tr('Cancel')}</button>
      <button type="submit" className="primary-button">{tr('Save')}</button>
    </div>
    {row&&<button type="button" className="lab-simple" onClick={()=>ask?save(()=>null):confirm(true)}>
      {ask?tr('Confirm'):custom?tr('Remove milestone'):tr('Reset')}</button>}
  </form>;
}

function Detail({row:r,f,rows,locale,edit}){
  const date=n=>n==null?'—':dateText(monthDate(f.today,n),locale,true);
  const parent=rows.find(g=>g.key===r.after);
  return <div className="lab-stack">
    <Data rows={[
      [tr('Saved'),f.money(r.saved)],[tr('Target amount'),f.money(r.target)],
      r.due&&[tr('Target date'),dateText(r.due,locale,true)],
      r.after&&[tr('Start after'),parent?.name||tr('No data yet')],
      !r.done&&[tr('Estimated completion'),r.early===r.late?date(r.early):date(r.early)+' – '+date(r.late)],
      !r.done&&r.due&&[tr('Required per month'),r.required!=null?f.money(r.required):'—'],
    ]}/>
    <p>{r.missing?tr('Choose a new dependency.'):r.done?tr('Goal reached'):
      tr('Required deposits use the later start date. Each path is a separate estimate.')}</p>
    <button type="button" className="secondary-button" onClick={edit}>{tr('Edit')}</button>
  </div>;
}
export default function Goals({c,f,handoff}) {
  const prefs=usePersonal(c,'milestones');
  const [open,expand]=useState(handoff?.goal||'');
  const [editing,edit]=useState('');
  const [error,fail]=useState('');
  const items=prefs?.items||[];
  const rows=prefs&&calc(()=>journey(f,items));
  if(!rows)return <p role="alert">{tr('Unable to load data.')}</p>;
  const row=rows.find(r=>r.key===editing);
  const count=rows.filter(r=>r.done).length,choices=names();
  const close=()=>{edit('');fail('');};
  const save=fn=>{
    try{
      const plan=fn();
      const next=updateJourney(f,items,plan?.key||editing,plan);
      if(!currentFrame(c,f)||!storePersonal(c,'milestones',{items:next}))throw Error('storage');
      close();expand(plan?.key||'');
    }catch(e){
      fail(e.message==='storage'?tr('Could not save. Please try again.'):e.message==='has_dependents'?
        tr('Remove dependent links first.'):tr('Check the name, amounts, dates and dependencies.'));
    }
  };
  if(editing)return <>
    <Editor row={row} c={c} f={f} rows={rows} close={close} save={save}/>
    {error&&<p role="alert" className="lab-feedback">{error}</p>}
  </>;
  return <>
    <Hero c={c} title={tr('Milestones reached')} amount={count+' / '+rows.length} mood={count?'celebrate':'garden'}
      caption={tr('Map a goal or add a private milestone on this device.')}/>
    {!!rows.length&&<ol className="lab-road">
      {rows.map(r=><li key={r.key} className={r.done?'reached':''}>
        <button type="button" aria-expanded={open===r.key} onClick={()=>expand(open===r.key?'':r.key)}>
          <span><Icon name={r.done?'check':icons[types.indexOf(r.kind)]} size={20}/></span>
          <span><small>{choices[types.indexOf(r.kind)]}</small><strong dir="auto">{r.name}</strong>
            <progress max="10000" value={r.progress} aria-label={r.name}/></span>
          <bdi>{pct(r.progress,c.lang?.locale)}</bdi>
        </button>
        {open===r.key&&<Detail f={f} row={r} rows={rows} locale={c.lang?.locale} edit={()=>edit(r.key)}/>}
      </li>)}
    </ol>}
    <button type="button" className="primary-button" onClick={()=>edit('new')}>{tr('Add milestone')}</button>
  </>;
}
