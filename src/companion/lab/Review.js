import React, {useMemo, useState} from 'react';
import { t as tr } from '../../lib/i18n';
import { currentFrame } from '../widgets/packet';
import { personal, storePersonal, usePersonal } from '../personal';
import { monthDate } from '../finance/assumptions';
import { monthly, snapshot } from '../finance/review';
import { reportData } from './report';
import { ReportActions } from './ReportActions';
import { calc, Data, dateText, Hero, Plot, Segments, Select } from './ui';

function CheckIn({c,f,records}){
  const [confirm,ask]=useState(false);
  const [status,show]=useState('');
  const saved=records.some(r=>r.code===f.code&&r.day===f.today);
  const update=remove=>{
    if(!currentFrame(c,f))return;
    try{
      const all=personal(c,'review')?.records||[];
      const next=remove?all.filter(row=>row.code!==f.code):snapshot(f,all);
      if(!storePersonal(c,'review',next.length?{records:next}:null))throw Error('storage');
      show(remove?tr('Deleted'):tr('Saved'));ask(false);
    }catch{show(tr('Could not save. Please try again.'));}
  };
  return <details><summary>{tr('Net worth check-ins')}</summary>
    <p>{tr('Save today’s net worth on this device for dated comparisons. Older balances are never guessed.')}</p>
    <Data rows={[[dateText(f.today,c.lang?.locale,true),f.money(f.worth)]]}/>
    {!f.offline&&<button type="button" className="lab-simple" onClick={()=>update(false)}>
      {saved?tr('Update'):tr('Save')}</button>}
    {records.some(r=>r.code===f.code)&&<div className="lab-actions">
      <button className="lab-simple" type="button" onClick={()=>confirm?update(true):ask(true)}>
        {confirm?tr('Confirm'):tr('Delete check-ins')+' · '+f.code}</button>
      {confirm&&<button className="lab-simple" type="button" onClick={()=>ask(false)}>{tr('Cancel')}</button>}
    </div>}
    {status&&<p role="status">{status}</p>}
  </details>;
}

function Story({c,f,r,report,go}) {
  const [speaking,say]=useState(false);
  const [page,setPage]=useState(0);
  const pages=[[tr('Summary'),[0,1]],[tr('Spending'),[2,3,4]],[tr('Patterns'),[5,6,7]]];
  const locale=c.lang?.locale;
  const trend=r.trend;
  const lines=trend.map(m=>m.count>0);
  const topics=pages[page][1].map(i=>report.grouped[i]);
  return <>
    <Hero c={c} title={tr('Net cash flow')} amount={f.money(r.net)} caption={report.period}
      mood={speaking?'speaking':r.net<0?'encouraging':r.net>0?'happy':'reading'}>
      {lines.every(Boolean)&&<>
        <Plot lines={[trend.map(m=>m.income),trend.map(m=>m.spending)]} selected={trend.length-1}
          labels={[dateText(trend[0].from,locale),dateText(r.end,locale)]}/>
        <div className="lab-compare">
          <div className="lab-variant lab-variant-0"><small>{tr('Income')}</small><strong>{f.money(r.income)}</strong></div>
          <div className="lab-variant lab-variant-1"><small>{tr('Expenses')}</small><strong>{f.money(r.spending)}</strong></div>
        </div>
      </>}
    </Hero>
    <section className="lab-story">
      <Segments value={page} onChange={setPage} options={pages.map(([label],i)=>[i,label])} label={tr('Monthly review')}/>
      <div key={page} className="lab-stack lab-readout">
        {topics.map(({title,note,rows})=><section key={title}>
          <h3>{title}</h3>
          {note&&<p>{note}</p>}
          {rows.length?<Data rows={rows}/>:<p>{tr('No data yet')}</p>}
        </section>)}
      </div>
    </section>
    <div className="lab-stack"><h3>{tr('Next steps')}</h3><p dir="auto">{report.tip}</p>
      <button type="button" className="lab-simple" onClick={()=>go(r.net<0?'rescue':'goals')}>
        {r.net<0?tr('Rescue mode'):tr('Life goals map')}</button></div>
    <ReportActions c={c} f={f} report={report} speaking={speaking} setSpeaking={say}/>
  </>;
}

export default function Review({c,f,go}){
  const [offset,choose]=useState(0);
  const prefs=usePersonal(c,'review');
  const data=useMemo(()=>prefs&&calc(()=>{
    const r=monthly(f,offset,prefs.records);
    return {r,report:reportData(c,f,r)};
  }),[c,f,offset,prefs]);
  const month=new Intl.DateTimeFormat(c.lang?.locale,{month:'long',year:'numeric',timeZone:'UTC'});
  const options=Array.from({length:13},(_,i)=>[i,month.format(new Date(monthDate(f.today,-i)+'T12:00:00Z'))]);
  return <>
    <Select label={tr('Month')} value={offset} onChange={s=>choose(Number(s))} options={options}/>
    {!data?<p role="alert">{tr('Unable to load data.')}</p>:data.r.current.length?
      <Story key={'story-'+offset} c={c} f={f} go={go} {...data}/>:<p>{tr('No data yet')}</p>}
    {prefs&&<CheckIn key={'check-'+offset} c={c} f={f} records={prefs.records||[]}/>}
  </>;
}
