import React, { useEffect, useRef, useState } from 'react';
import { t as tr } from '../../lib/i18n';
import Icon from '../../components/Icon';
import { currentFrame } from '../widgets/packet';
import { basisPoints, localNumber, natural } from '../finance/assumptions';
import { purchaseImpact } from '../finance/purchase';
import { readPrice } from '../finance/priceScan';
import { calc, Data, Goal, Hero, Input, Invalid, lengthText, optional, Range, read, Segments,
  Select, useFields } from './ui';

function Scanner({c,f,onUse}){
  const selector=useRef(null),serial=useRef(0);
  const [scan,setScan]=useState(null);
  useEffect(()=>{
    const clear=()=>{serial.current++;setScan(null);};
    document.addEventListener('visibilitychange',clear);
    return ()=>{serial.current++;document.removeEventListener('visibilitychange',clear);};
  },[]);
  const active=id=>id===serial.current&&!document.hidden&&currentFrame(c,f);
  const review=async e=>{
    const file=e.target.files?.[0];
    e.target.value='';
    if(!file||!currentFrame(c,f)||document.hidden)return;
    const id=++serial.current;
    setScan({pending:true});
    let result;
    try {result=await readPrice(file,f.code);}catch{result=null;}
    if(active(id))setScan({amount:result,id});
  };
  return <>
    <input hidden ref={selector} type="file" accept="image/jpeg,image/png,image/webp" onChange={review} aria-label={tr('Choose photo')}/>
    <button type="button" className="lab-simple" disabled={scan?.pending} onClick={()=>selector.current?.click()}>
      <Icon name="scan"/>{tr('Scan receipt')} · {tr('On this device')}
    </button>
    {scan&&<div className="lab-stack">
      <p role="status">{scan.pending?tr('Please wait…'):scan.amount?tr('Price')+' · '+f.money(read(scan.amount,f,c)):tr('Check the amount and try again.')}</p>
      <div className="lab-actions">
        {scan.amount&&<button type="button" className="primary-button" onClick={()=>{
          if(active(scan.id))onUse(scan.amount);
          setScan(null);
        }}>{tr('Use amount')}</button>}
        <button type="button" className="secondary-button" onClick={()=>{serial.current++;setScan(null);}}>{tr('Cancel')}</button>
      </div>
    </div>}
  </>;
}

function Results({c,f,r,price,years}){
  const money=f.money;
  const locale=c.lang?.locale;
  const duration=n=>lengthText(n,'month',locale);
  return <>
    <Hero c={c} title={tr('After purchase')} amount={money(r.after)}
      mood={r.covered?'shopping':'thinking'}
      caption={tr('Upcoming bills')+' · '+lengthText(30,'day',locale)+' · '+money(r.bills)}>
      <Data rows={[[tr('Balance after bills'),money(r.remaining)],
        r.limitLeft!=null&&[tr('Remaining budget'),money(r.limitLeft)]]}/>
    </Hero>
    {r.periods>0&&<>
      <div className="lab-compare">
        <div className="lab-variant"><small>{tr('Cash')}</small><strong>{money(price)}</strong></div>
        <div className="lab-variant"><small>{tr('Installments')}</small><strong>{money(r.cost)}</strong></div>
      </div>
      <Data rows={[
        [tr('Due today'),money(r.now)],[tr('Financing cost'),money(r.premium)],
        [lengthText(30,'day',locale),money(r.due30)],
      ]}/>
    </>}
    <small>{tr('The first payment and fees are due today. Bill coverage excludes future income.')}</small>
    <Data rows={[
      r.minutes!=null&&[tr('Working hours'),lengthText(r.minutes/60,'hour',locale)],
      r.saveFirst!=null&&[tr('Save first'),duration(r.saveFirst)],
      r.delay!=null&&[tr('Savings goal delay'),duration(r.delay)],
      r.reserveMonths&&[tr('Emergency fund'),duration(r.reserveMonths.before)+' → '+duration(r.reserveMonths.after)],
      r.fund&&r.reserveMonths&&[tr('If you use this fund'),duration(r.reserveMonths.ifUsed)],
      r.next&&[tr('Current plan')+' · '+tr('Per month'),money(r.next.base)],
      r.next&&[tr('After purchase')+' · '+lengthText(1,'month',locale),money(r.next.first)],
      r.next&&r.periods>1&&[tr('Monthly payment')+' · 2–'+r.periods,money(r.next.later)],
      r.projected&&[tr('Opportunity cost')+' · '+lengthText(years,'year',locale),money(r.projected.interest)],
    ]}/>
    {r.delay!=null&&<small>{tr('Delay assumes the full cost comes from contributions to the selected goal.')}</small>}
    {r.projected&&<small>{tr('Hypothetical growth on the cash price, compounded annually before tax and fees.')}</small>}
  </>;
}

export default function Purchase({c,f,access}){
  const {values:v,bind}=useFields({pay:'cash',years:1});
  const locale=c.lang?.locale;
  const money=key=>optional(v[key],f,c);
  const terms=v.pay==='loan';
  const goals=f.goals.length+f.plans.length>0;
  const price=calc(()=>read(v.price,f,c));
  const budgets=f.budgets.map(b=>[b.category,b.name+' · '+f.money(b.left)]);
  const result=price&&calc(()=>{
    const matches=v.budget?f.budgets.filter(b=>b.category===v.budget):[];
    const budget=matches[0];
    if(v.budget&&matches.length!==1)throw new Error('missing_budget');
    return purchaseImpact(f,{price,terms:terms?{count:natural(localNumber(v.count,locale),1,360),
      payment:read(v.payment,f,c),down:money('down')??0,fees:money('fees')??0}:null,
      rate:access.simulations&&v.rate?basisPoints(v.rate,locale):null,years:v.years,
      hourly:money('hourly'),budget:budget?.left??money('limit'),goal:v.goal,
      contribution:money('contribution'),essentials:money('essentials'),emergency:v.emergency,
      monthlyIncome:money('income'),monthlyExpenses:money('expenses')});
  });
  return <>
    <Input label={tr('Price')+' · '+f.code} {...bind('price')}/>
    <Scanner c={c} f={f} onUse={bind('price').onChange}/>
    <Segments label={tr('Payment method')} options={[[ 'cash',tr('Cash')],['loan',tr('Installments')]]} {...bind('pay')}/>
    {terms&&<div className="lab-grid">
      <Input label={tr('Monthly payment')} {...bind('payment')}/>
      <Input label={tr('Number of payments')} kind="numeric" {...bind('count')}/>
      <Input label={tr('Down payment')} hint="0" {...bind('down')}/>
      <Input label={tr('Fees')} hint="0" {...bind('fees')}/>
    </div>}
    <details><summary>{tr('Assumptions')}</summary>
      <div className="lab-stack">
        {!!budgets.length&&<Select label={tr('Category')} options={[[ '',tr('Custom')],...budgets]} {...bind('budget')}/>}
        <div className="lab-grid">
          {!v.budget&&<Input label={tr('Remaining budget')} {...bind('limit')}/>}
          <Input label={tr('Hourly pay')} {...bind('hourly')}/>
          <Input label={tr('Monthly income')} {...bind('income')}/>
          <Input label={tr('Monthly expenses')} {...bind('expenses')}/>
          <Input label={tr('Monthly savings')} {...bind('contribution')}/>
          {goals&&<Goal f={f} {...bind('goal')}/>}
          <Input label={tr('Monthly essentials')} {...bind('essentials')}/>
          {goals&&<Goal f={f} label={tr('Emergency fund')} {...bind('emergency')}/>}
        </div>
        {access.simulations&&<>
          <Input label={tr('Annual return')+' (%)'} {...bind('rate')}/>
          {v.rate&&<Range label={tr('Years')} max={40} {...bind('years')}/>}
        </>}
      </div>
    </details>
    {result?<Results c={c} f={f} r={result} price={price} years={v.years}/>:v.price?<Invalid/>:null}
  </>;
}
