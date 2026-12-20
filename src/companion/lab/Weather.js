import React, { useMemo, useState } from 'react';
import { t as tr } from '../../lib/i18n';
import { shiftDay } from '../units';
import { forecast } from '../finance/weather';
import { calc, Data, dateText, Goal, Hero, Input, Invalid, lengthText, optional, Plot, Range, Segments, useFields } from './ui';
import './weather.css';

function outlook(){
  return {
    sun:[tr('Sunny'),'sunny',tr('Your projected balance stays above the reserve.')],
    clouds:[tr('Partly cloudy'),'calendar',tr('Upcoming bills')],
    rain:[tr('Rainy'),'raincoat',tr('Little room above the reserve.')],
    storm:[tr('Storm'),'umbrella',tr('Your balance could drop below zero.')],
    rainbow:[tr('Rainbow'),'celebrate',tr('Goal reached')],
  };
}

export default function Weather({c,f,go}){
  const [days,setDays]=useState(30);
  const [day,select]=useState(30);
  const {values:v,bind}=useFields({});
  const locale=c.lang?.locale;
  const end=shiftDay(f.today,days-1);
  const result=useMemo(()=>calc(()=>forecast(f,{days,goal:v.goal,payday:v.payday,
    ...Object.fromEntries(['perDay','incoming','reserve'].map(k=>[k,optional(v[k],f,c)??0]))})),[v,days,f,c]);
  const [name,mood,explanation]=outlook()[result?.condition]||[];
  const point=result?.timeline[day-1];
  const cash=f.money;
  return <>
    <Segments options={[7,30,90].map(n=>[n,lengthText(n,'day',locale)])} label={tr('Period')} value={days}
      onChange={n=>{setDays(n);select(n);}}/>
    {point?<Hero c={c} title={name+' · '+tr('Projected balance')} amount={cash(point.cash)} caption={explanation}
      mood={mood} sky={result.condition}>
      <Plot lines={[result.timeline.map(p=>p.cash)]} selected={day-1} labels={[dateText(f.today,locale),dateText(end,locale)]}/>
      <Range label={tr('Date')} value={day} max={days} onChange={select} output={dateText(point.day,locale,true)}/>
    </Hero>:<Invalid/>}
    {point&&result.room<0&&<button type="button" className="secondary-button" onClick={()=>go('rescue',
      {days,perDay:v.perDay,payday:v.payday,incoming:v.incoming,reserve:v.reserve})}>{tr('Rescue mode')}</button>}
    {point&&<Data rows={[
      [tr('Available balance'),cash(f.cash)],
      [tr('Upcoming bills'),cash(result.due)],
      [tr('Other spending'),cash(result.variable)],
      [tr('Expected income'),cash(result.received)],
      [tr('Lowest balance'),cash(result.low)],
      [tr('Safe to spend')+' · '+tr('Per day'),cash(result.daily)],
      result.shortage&&[tr('Shortfall'),dateText(result.shortage,locale,true)],
    ]}/>}
    <details open>
      <summary>{tr('Assumptions')}</summary>
      <div className="lab-stack">
        <p>{tr('Only known bills, overdue amounts and the figures below are included. Income counts on its date.')}</p>
        <div className="lab-grid">
          <Input label={tr('Other spending')+' · '+tr('Per day')} {...bind('perDay')} hint="0"/>
          <Input label={tr('Reserve')} {...bind('reserve')} hint="0"/>
          <Input label={tr('Expected income')} {...bind('incoming')} hint="0"/>
          <Input label={tr('Payday')} kind="date" min={f.today} max={end} {...bind('payday')}/>
        </div>
        {!!(f.goals.length+f.plans.length)&&<Goal f={f} {...bind('goal')}/>}
      </div>
    </details>
    {point&&<>
      <details><summary>{tr('How it works')}</summary><div className="lab-stack">
        <p>{tr('Daily spending is capped by the tightest day after bills and your reserve. Rain means the cushion reaches 20% of starting cash or less.')}</p>
        <h4>{dateText(point.day,locale,true)}</h4>
        <Data rows={[[tr('Income'),cash(point.pay)],[tr('Bills'),cash(point.due)],[tr('Other spending'),cash(optional(v.perDay,f,c)??0)]]}/>
        {result.bills.length>0&&<><h4>{tr('Scheduled payments')}</h4>
          <Data rows={result.bills.map(o=>[o.name+' · '+dateText(o.day,locale), (o.estimate?'≈ ':'')+cash(o.due)])}/></>}
      </div></details>
    </>}
  </>;
}
