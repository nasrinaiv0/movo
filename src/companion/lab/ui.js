import React, { useId, useRef, useState } from 'react';
import { t as tr } from '../../lib/i18n';
import { usePillGlide } from '../../lib/pillGlide';
import Companion from '../Companion';
import { decimal } from '../units';
import useActivity from '../useActivity';
import { targetList, amountInput } from '../finance/assumptions';

export function useFields(initial){
  const [values,set]=useState(initial);
  const change=patch=>set(old=>({...old,...patch}));
  const bind=key=>({value:values[key]??'',onChange:value=>change({[key]:value})});
  return {values,change,bind,set};
}
export const calc=fn=>{try{return fn();}catch{return null;}};
export const textOf=(n,code)=>n==null?'':decimal(n,code);
export const read=(v,f,c)=>amountInput(v,f.code,c.lang?.locale);
export const optional=(v,f,c)=>v==null||v.trim()===''?null:read(v,f,c);
export const format=(n,locale,digits=1)=>new Intl.NumberFormat(locale,{maximumFractionDigits:digits}).format(n);
export const pct=(bps,locale)=>bps==null?'—':new Intl.NumberFormat(locale,{style:'percent',maximumFractionDigits:2}).format(bps/10000);
export const dateText=(day,locale,long=false)=>new Intl.DateTimeFormat(locale,{day:'numeric',month:'short',
  ...(long?{year:'numeric'}:{}),timeZone:'UTC'}).format(new Date(day+'T12:00:00Z'));
export const lengthText=(n,unit,locale)=>new Intl.NumberFormat(locale,{style:'unit',unit,unitDisplay:'long',maximumFractionDigits:2}).format(n);
export function Input({label,value,onChange,hint,kind='decimal',...rest}){
  const date=kind==='date';
  return <label className="lab-field"><span>{label}</span>
    <input type={date?'date':'text'} autoComplete="off" spellCheck={false}
      inputMode={date?undefined:kind} value={value} maxLength={21} placeholder={hint}
      onChange={e=>onChange(e.target.value)} {...rest}/>
  </label>;
}
export function Select({label,options,value,onChange}){
  const missing=!options.some(([id])=>String(id)===String(value));
  return <label className="lab-field"><span>{label}</span>
    <select value={value} onChange={e=>onChange(e.target.value)}>
      {missing&&<option value={value} disabled>{tr('No data yet')}</option>}
      {options.map(([id,title])=><option key={id} value={id}>{title}</option>)}
    </select>
  </label>;
}
export function Goal({f,label=tr('Savings goal'),...props}){
  const options=targetList(f).map(g=>[g.key,g.name]);
  return <Select label={label} options={[[ '',tr('Choose a goal')],...options]} {...props}/>;
}
export function Segments({options,value,onChange,label}){
  const row=usePillGlide(value);
  return <div className="lab-segments" ref={row} role="group" aria-label={label}>
    {options.map(([id,title])=><button type="button" key={id} aria-pressed={value===id}
      onClick={()=>onChange(id)}>{title}</button>)}
  </div>;
}
export function Data({rows}){
  return <dl className="lab-data">
    {rows.filter(Boolean).map(([key,value],i)=><div key={i}><dt dir="auto">{key}</dt><dd dir="auto">{value??'—'}</dd></div>)}
  </dl>;
}
export function Range({label,min=1,max,value,onChange,output}){
  const id=useId();
  return <div className="lab-range"><label htmlFor={id}>{label}</label><output htmlFor={id}>{output??value}</output>
    <input id={id} type="range" min={min} max={max} value={value} aria-valuetext={String(output??value)}
      onChange={e=>onChange(Number(e.target.value))}/>
  </div>;
}

export function Hero({c,title,amount,caption,mood='thinking',sky='',children}){
  const host=useRef(null);
  const mode=useActivity(host,!!c.prefs?.mascotPaused);
  return <section ref={host} className={'lab-hero lab-'+(sky||'plain')+' lab-motion-'+mode}>
    {sky&&<div className="lab-sky" aria-hidden="true">
      <i/><i/><i/>{['storm','rain'].includes(sky)&&[0,1,2,3,4,5,6,7].map(n=><b key={n} style={{'--n':n}}/>)}
    </div>}
    <div className="lab-callout">
      <div><span>{title}</span><strong dir="auto">{amount}</strong>{caption&&<span>{caption}</span>}</div>
      <Companion prefs={c.prefs} premium={c.can('premiumMascots')} plan={c.plan} action={mood} size={116}/>
    </div>
    {children}
  </section>;
}

// One domain for every line. The values table and range input supply a text
// equivalent, including exact currency precision for each selected point.
export function Plot({lines,selected,labels=[]}){
  const values=lines.flat();
  if(!values.length||!values.every(Number.isFinite))return null;
  const min=Math.min(...values,0),max=Math.max(...values,0);
  const y=n=>91-(n-min)/Math.max(1,max-min)*82;
  const x=(i,n)=>4+i*312/Math.max(1,n-1);
  const main=lines[0];
  return <div className="lab-chart" aria-hidden="true">
    <svg viewBox="0 0 320 100" preserveAspectRatio="none" focusable="false">
      <path d={'M4 '+y(0)+' H316'} fill="none" stroke="currentColor" strokeDasharray="3 4" opacity=".45"/>
      {lines.map((series,k)=><polyline key={k} className={'lab-line lab-line-'+k} fill="none"
        vectorEffect="non-scaling-stroke" strokeLinecap="round" strokeLinejoin="round"
        points={series.map((n,i)=>x(i,series.length)+','+y(n)).join(' ')}/>)}
      {main[selected]!=null&&<><line x1={x(selected,main.length)} x2={x(selected,main.length)}
        y1={3} y2={97} stroke="currentColor" opacity=".36"/>
        <circle cx={x(selected,main.length)} cy={y(main[selected])} r="3.8" className="lab-point"/></>}
    </svg>
    {!!labels.length&&<div className="lab-axis">{labels.map((l,i)=><span key={i}>{l}</span>)}</div>}
  </div>;
}
export function Invalid(){
  return <p role="status" className="lab-feedback">{tr('Check the amount and try again.')}</p>;
}
export function Premium({c}){
  return <button type="button" className="secondary-button lab-wide" onClick={c.openPlans}>{tr('View plans')}</button>;
}
