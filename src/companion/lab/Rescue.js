import React, { useMemo, useState } from 'react';
import { t as tr } from '../../lib/i18n';
import { shiftDay } from '../units';
import { basisPoints } from '../finance/assumptions';
import { recovery, payoff } from '../finance/rescue';
import { Data, Goal, Hero, Input, Invalid, Segments, Select, calc, dateText,
  lengthText, optional, read, textOf, useFields } from './ui';

function Debt({c,f}) {
  const {values:v,bind,change}=useFields({});
  const locale=c.lang?.locale;
  const result=calc(()=>payoff(read(v.amount,f,c),basisPoints(v.apr,locale,0,100000),read(v.payment,f,c)));
  const loans=(f.loans||[]).filter(l=>l.remaining>0&&l.name);
  return <details><summary>{tr('Debt repayment')}</summary><div className="lab-stack">
    <p>{tr('A separate estimate with monthly interest and no fees. No payment will be made.')}</p>
    {!!loans.length&&<Select label={tr('Loan')} value={v.loan||''}
      options={[[ '',tr('Custom')],...loans.map(l=>[String(l.id),l.name])]}
      onChange={loan=>change({loan,amount:textOf(loans.find(l=>String(l.id)===loan)?.remaining,f.code)})}/>}
    <Input label={tr('Amount owed')} value={v.amount||''} onChange={amount=>change({amount,loan:''})}/>
    <div className="lab-grid">
      <Input label={tr('Annual interest rate')+' (%)'} {...bind('apr')}/>
      <Input label={tr('Monthly payment')} {...bind('payment')}/>
    </div>
    {result?.state==='paid'?<Data rows={[
      [tr('Time to repay'),lengthText(result.months,'month',locale)],
      [tr('Total interest'),f.money(result.interest)],[tr('Total paid'),f.money(result.paid)]]}/>:
      result?<p role="status">{result.state==='long'?tr('More than 50 years'):tr('The payment would not reduce the debt.')}</p>:
      v.amount&&v.apr&&v.payment?<Invalid/>:null}
  </div></details>;
}

const toggle=(items,id)=>items.includes(id)?items.filter(key=>key!==id):[...items,id];
export default function Rescue({c,f,handoff}) {
  const [days,setDays]=useState(handoff?.days||30);
  const {values:v,bind,change}=useFields({priorities:[],pause:[],essentials:handoff?.perDay,
    incoming:handoff?.incoming,payday:handoff?.payday,buffer:handoff?.reserve});
  const locale=c.lang?.locale;
  const end=shiftDay(f.today,days-1);
  const r=useMemo(()=>calc(()=>recovery(f,{days,emergency:v.fund,payday:v.payday,
    priorities:v.priorities,pause:v.pause,...Object.fromEntries(
      ['essentials','buffer','extra','incoming'].map(k=>[k,optional(v[k],f,c)??0]))})),[f,c,v,days]);
  const cash=f.money;
  return <>
    <Segments label={tr('Period')} value={days} options={[7,30,90].map(n=>[n,lengthText(n,'day',locale)])}
      onChange={n=>{setDays(n);change({priorities:[],pause:[]});}}/>
    {r?<Hero c={c} title={r.gap?tr('Reserve gap'):tr('Flexible spending per day')}
      amount={cash(r.gap||r.flexible)} mood={r.gap?'umbrella':'encouraging'}
      caption={r.firstRisk?tr('First day at risk')+' · '+dateText(r.firstRisk,locale,true):tr('After bills, essentials and your reserve.')}>
      <Data rows={[
        [tr('Lowest balance')+' · '+tr('Before'),cash(r.baseline.low)],
        [tr('Lowest balance')+' · '+tr('After'),cash(r.scenario.low)],
        [tr('Projected balance'),cash(r.scenario.remaining)],
        r.avoided>0&&[tr('Renewals set aside'),cash(r.avoided)],
      ]}/>
    </Hero>:<Invalid/>}
    <p>{tr('Try changes here without making payments or cancelling subscriptions.')}</p>
    <div className="lab-grid">
      <Input label={tr('Daily essentials')} {...bind('essentials')} hint="0"/>
      <Input label={tr('Reserve')} {...bind('buffer')} hint="0"/>
      <Input label={tr('Expected income')} {...bind('incoming')} hint="0"/>
      <Input label={tr('Payday')} kind="date" {...bind('payday')} min={f.today} max={end}/>
    </div>
    <Input label={tr('Extra debt payment today')} {...bind('extra')} hint="0"/>
    {r&&r.review.length>0&&<details open><summary>{tr('Payment priorities')}</summary>
      <p>{tr('Pin essentials first. Only future renewals can be left out of this scenario.')}</p>
      <ul className="lab-priorities">{r.review.map(o=><li key={o.id}>
        <div className="lab-meta"><strong dir="auto">{o.name||tr('Bills')}</strong>
          <bdi>{o.estimate?'≈ ':''}{cash(o.due)}</bdi></div>
        <small>{dateText(o.day,locale,true)}{o.atRisk?' · '+tr('Review payment'):''}</small>
        <div className="lab-actions">
          <label><input type="checkbox" checked={o.priority} onChange={()=>change({
            priorities:toggle(v.priorities,o.id),pause:v.pause.filter(id=>id!==o.id)})}/>{tr('Essential')}</label>
          {o.optional&&<label><input type="checkbox" checked={o.paused}
            onChange={()=>change({pause:toggle(v.pause,o.id)})}/>{tr('Exclude in scenario')}</label>}
        </div>
      </li>)}</ul>
    </details>}
    {!r&&(v.fund||(v.priorities.length+v.pause.length)>0)&&<button className="lab-simple" type="button"
      onClick={()=>change({pause:[],priorities:[],fund:''})}>{tr('Reset')}</button>}
    {!!f.goals.length&&<Goal f={{...f,plans:[]}} label={tr('Emergency fund')} {...bind('fund')}/>}
    {r&&v.fund&&<Data rows={[[tr('Saved'),cash(r.available)],
      [tr('Possible draw'),cash(r.needed)],[tr('Remaining gap'),cash(r.afterFund)]]}/>}
    {r&&<div className="lab-stack">
      <h3>{tr('Recovery milestones')}</h3>
      <Data rows={[[tr('Cover essentials'),cash(Math.max(0,-r.scenario.low))],
        [tr('Protect your reserve'),cash(r.gap)],[tr('Flexible spending per day'),cash(r.flexible)]]}/>
      <small>{tr('Each gap is a separate target. An emergency draw is only an illustration.')}</small>
    </div>}
    <Debt c={c} f={f}/>
  </>;
}
