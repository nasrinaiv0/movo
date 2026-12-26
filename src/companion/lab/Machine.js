import React, { useMemo, useState } from 'react';
import { t as tr } from '../../lib/i18n';
import { basisPoints, monthDate, suggested } from '../finance/assumptions';
import { simulate } from '../finance/timeMachine';
import { calc, Data, dateText, Goal, Hero, Input, Invalid, lengthText, optional, Plot, Range, read,
  Segments, Select, textOf, useFields } from './ui';

function kinds(){
  return [
    ['stop',tr('Stop working')],['raise',tr('Pay raise')],['car',tr('Buy a car')],
    ['move',tr('Relocation')],['home',tr('Buy a home')],['business',tr('Start a business')],
    ['save',tr('Additional savings')],['retire',tr('Retirement')],['custom',tr('Custom')],
  ];
}

const preset=kind=>({kind,once:'',saving:'',nextIncome:['stop','retire'].includes(kind)?'0':'',nextExpenses:''});
function comparison(result,period,index,advanced){
  const tracks=advanced?['expected','current','lower','upper']:['expected','current'];
  const data=tracks.map(t=>result[t][period]);
  const t=Math.min(index??Infinity,data[0].length-1);
  return {lines:data.map(series=>series.map(m=>m.cash)),index:t,focus:data[0][t],rows:data.map(series=>series[t])};
}
function Outcome({c,f,result,advanced}){
  const locale=c.lang?.locale;
  const [period,setPeriod]=useState('months');
  const [cursor,move]=useState(null);
  const {lines,index,focus,rows}=comparison(result,period,cursor,advanced);
  const {firstShortfall,reached,funded,goalLeft,months}=result.expected;
  const cash=f.money;
  const label=day=>dateText(day,locale,true);
  const names=[tr('Expected'),tr('Current plan'),tr('Conservative'),tr('Optimistic')];
  const when=n=>n===0?tr('Today'):label(months[n-1].end);
  return <>
    <Hero c={c} title={tr('Projected balance')} amount={cash(focus.cash)} caption={label(focus.end)}
      mood={focus.cash<0?'umbrella':result.target&&reached!=null&&focus.number>=reached?'celebrate':'telescope'}>
      <Plot lines={lines} selected={index} labels={[label(months[period==='years'?Math.min(11,months.length-1):0].end),label(months[months.length-1].end)]}/>
      {lines[0].length>1&&<Range label={tr('Date')} max={lines[0].length} value={index+1} output={label(focus.end)}
        onChange={v=>move(v-1)}/>}
    </Hero>
    <Segments label={tr('Period')} value={period} onChange={p=>{move(null);setPeriod(p);}}
      options={[[ 'months',tr('Monthly')],['years',tr('Yearly')]]}/>
    <div className="lab-compare">
      {rows.map((point,i)=><div key={i} className={'lab-variant lab-variant-'+i}>
        <small>{names[i]}</small><strong dir="auto">{cash(point.cash)}</strong>
      </div>)}
    </div>
    <details open><summary>{label(focus.start)} – {label(focus.end)}</summary>
      <Data rows={[
        [tr('Income'),cash(focus.income)],[tr('Expenses'),cash(focus.expenses)],
        [tr('One-time cost'),cash(focus.once)],[tr('Savings'),cash(focus.allocated)],[tr('Change'),cash(focus.net)],
      ]}/>
    </details>
    <Data rows={[[tr('Available balance'),cash(f.cash)],[tr('Change')+' · '+tr('Current plan'),cash(result.change)],
      [tr('Savings')+' · '+tr('Total'),cash(funded)],
      firstShortfall!=null&&[tr('Shortfall'),when(firstShortfall)],
      result.target&&[result.target.name,reached==null?tr('Remaining')+' · '+cash(goalLeft):when(reached)],
    ]}/>
    <small>{tr('Totals cover the full period. Bills set a floor for monthly expenses. Overdue amounts are added once. Savings reduce available cash.')}</small>
  </>;
}

export default function Machine({f,c,initial,access}){
  const advanced=access.platinum;
  const locale=c.lang?.locale;
  const seed=useMemo(()=>calc(()=>suggested(f)),[f]);
  const {values:v,change,bind}=useFields(()=>({...preset(initial==='retire'?'retire':'save'),
    months:advanced?36:12,after:0,income:textOf(seed?.income,f.code),expenses:textOf(seed?.spending,f.code),
    inflation:'0',spread:advanced?'10':'0'}));
  const money=key=>optional(v[key],f,c);
  const result=calc(()=>{
    const income=read(v.income,f,c),expenses=read(v.expenses,f,c);
    const nextIncome=v.kind==='stop'?0:money('nextIncome')??income;
    if(v.kind==='raise'&&nextIncome<=income)return null;
    return simulate(f,{kind:v.kind,months:v.months,after:v.after,income,expenses,nextIncome,
      nextExpenses:money('nextExpenses')??expenses,once:money('once')??0,saving:money('saving')??0,goal:v.goal,
      inflation:basisPoints(v.inflation,locale,-1000,5000),spread:basisPoints(v.spread,locale,0,5000)});
  });
  const requiresChange=['car','home','move','business'].includes(v.kind)&&!v.once&&!v.nextExpenses;
  const costLabel={car:tr('Buy a car'),home:tr('Buy a home'),business:tr('Start a business'),move:tr('Relocation')}[v.kind];
  return <>
    <Select label={tr('Scenario')} {...bind('kind')} options={kinds()} onChange={kind=>change(preset(kind))}/>
    <Range label={tr('Period')} min={1} max={advanced?360:12} value={v.months}
      output={lengthText(v.months,'month',locale)} onChange={months=>change({months,after:Math.min(v.after,months-1)})}/>
    {v.months>1&&<Range label={tr('Start date')} min={0} max={v.months-1}
      output={dateText(monthDate(f.today,v.after),locale,true)} {...bind('after')}/>}
    <h4>{tr('Current plan')}</h4>
    <div className="lab-grid">
      <Input label={tr('Monthly income')} {...bind('income')}/>
      <Input label={tr('Monthly expenses')} {...bind('expenses')}/>
    </div>
    {seed?.count>0&&<small>{tr('Starting figures use active months from the last three complete months.')}</small>}
    <h4>{tr('Assumptions')}</h4>
    <div className="lab-grid">
      <Input label={tr('New income')} {...bind('nextIncome')} disabled={v.kind==='stop'} hint={v.income}/>
      <Input label={tr('New expenses')} {...bind('nextExpenses')} hint={v.expenses}/>
      <Input label={costLabel?costLabel+' · '+tr('One-time cost'):tr('One-time cost')} {...bind('once')} hint="0"/>
      <Input label={tr('Monthly savings')} {...bind('saving')} hint="0"/>
    </div>
    {!!(f.goals.length+f.plans.length)&&<Goal f={f} {...bind('goal')}/>}
    {advanced&&<details><summary>{tr('Advanced')} · {v.inflation}% · ±{v.spread}%</summary>
      <div className="lab-stack">
        <div className="lab-grid">
          <Input label={tr('Annual inflation')+' (%)'} {...bind('inflation')}/>
          <Input label={tr('Scenario range')+' (%)'} {...bind('spread')}/>
        </div>
        <p>{tr('Inflation changes expenses each year. The range moves income and expenses in opposite directions.')}</p>
      </div>
    </details>}
    {!result||requiresChange?<Invalid/>:<Outcome c={c} f={f} advanced={advanced} result={result}/>}
  </>;
}
