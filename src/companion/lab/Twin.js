import React, { useMemo, useState } from 'react';
import { t as tr } from '../../lib/i18n';
import { usePersonal, storePersonal } from '../personal';
import { twinProfile } from '../finance/twin';
import { calc, Data, dateText, Hero, Input, Invalid, lengthText, optional,
  pct, Plot, Premium, textOf, useFields } from './ui';

function Corrections({c,f,m,profile,save}){
  const {values:v,bind}=useFields(()=>({
    income:textOf(profile.income,f.code),expenses:textOf(profile.expenses,f.code),saving:textOf(profile.saving,f.code),
  }));
  const override=calc(()=>({enabled:true,code:f.code,income:optional(v.income,f,c),
    expenses:optional(v.expenses,f,c),saving:optional(v.saving,f,c)}));
  return <details><summary>{tr('Edit assumptions')}</summary>
    <div className="lab-stack">
      <div className="lab-grid">
        <Input label={tr('Monthly income')} {...bind('income')} hint={textOf(m.income,f.code)}/>
        <Input label={tr('Monthly expenses')} {...bind('expenses')} hint={textOf(m.spending,f.code)}/>
        <Input label={tr('Monthly savings')} {...bind('saving')} hint="0"/>
      </div>
      {!override&&<Invalid/>}
      <div className="lab-actions">
        <button type="button" className="secondary-button" onClick={()=>save({enabled:true,code:f.code})}>{tr('Reset')}</button>
        <button type="button" className="primary-button" disabled={!override} onClick={()=>save(override)}>{tr('Save changes')}</button>
      </div>
    </div>
  </details>;
}

function Model({c,f,m,profile,save}){
  const l=c.lang?.locale;
  const label=n=>lengthText(n,'month',l);
  const confidence={higher:tr('High'),low:tr('Low'),medium:tr('Medium')};
  if(!m)return <Invalid/>;
  if(m.limited)return <p className="lab-feedback" role="status">
    {tr('Add records in at least three of the last six complete months.')} · {label(m.count)}
  </p>;
  const cash=f.money,months=m.path.months;
  return <>
    <Hero c={c} title={tr('Projected balance')+' · '+label(12)} amount={cash(m.path.cash)}
      mood={m.runway==null?'telescope':'umbrella'} caption={tr('Confidence')+' · '+confidence[m.confidence]}>
      <Plot lines={[[f.cash,...months.map(row=>row.cash)]]} labels={[tr('Today'),dateText(months[11].end,l,true)]}/>
    </Hero>
    <Data rows={[
      [tr('Monthly income'),cash(m.inputs.income)],[tr('Monthly expenses'),cash(m.inputs.expenses)],
      [tr('Monthly savings'),cash(m.inputs.saving)],
      [tr('Cash runway'),m.runway==null?'≥ '+label(12):label(m.runway)],
    ]}/>
    <Corrections key={JSON.stringify(profile)} c={c} f={f} m={m} profile={profile} save={save}/>
    <h4>{tr('Last 6 months')}</h4>
    <Data rows={[
      [tr('Income')+' · '+tr('Median'),cash(m.income)],[tr('Expenses')+' · '+tr('Median'),cash(m.spending)],
      [tr('Savings rate'),pct(m.rate,l)],[tr('Cash flow variation'),cash(m.deviation)],
      [tr('Spending change'),cash(m.change)],
      [tr('Months with a surplus'),m.positive+' / '+m.count],
    ]}/>
    {!!m.recurring.length&&<details><summary>{tr('Possible recurring payments')}</summary>
      <Data rows={m.recurring.slice(0,20).map(p=>[p.name+' · '+lengthText(p.days,'day',l),
        (p.type==='income'?tr('Income'):tr('Expenses'))+' · '+cash(p.amount)])}/>
    </details>}
    <details><summary>{tr('How it works')}</summary>
      <p>{tr('Active months set the medians. Spending change compares the last two active months to earlier ones. Variation is the average distance from median cash flow.')}</p>
      <p>{tr('Confidence depends on months of data and cash flow stability. Repeated payments are clues only.')}</p>
    </details>
  </>;
}
export default function Twin({c,f,access}){
  const profile=usePersonal(c,'twin');
  const [error,fail]=useState(false);
  const [confirm,ask]=useState(false);
  const enabled=access.twin&&profile?.enabled===true&&profile.code===f.code;
  const model=useMemo(()=>enabled?calc(()=>twinProfile(f,profile)):null,[enabled,f,profile]);
  const saved=!!profile&&Object.keys(profile).length>0;
  const save=values=>{
    if(values?.enabled&&!access.twin)return;
    fail(!storePersonal(c,'twin',values));
    ask(false);
  };
  if(!profile)return <p role="status">{tr('Try again')}</p>;
  return <>
    <p>{tr('Use six months of records on this device. Only your choices are saved. Deleting the model keeps your records.')}</p>
    {error&&<p role="alert">{tr('Try again')}</p>}
    {!access.twin?<Premium c={c}/>:enabled?<Model c={c} f={f} m={model} profile={profile} save={save}/>:
      profile.code&&profile.code!==f.code?<p className="lab-feedback">{tr('Currency')} · {profile.code}</p>:
      <button className="primary-button" type="button" onClick={()=>save({...profile,enabled:true,code:f.code})}>{tr('Enable')}</button>}
    {saved&&<div className="lab-actions">
      {profile.enabled&&<button type="button" className="secondary-button" onClick={()=>save({...profile,enabled:false})}>{tr('Turn off')}</button>}
      {confirm?<><button type="button" className="secondary-button" onClick={()=>ask(false)}>{tr('Cancel')}</button>
        <button type="button" className="primary-button" onClick={()=>save(null)}>{tr('Delete')}</button></>:
        <button type="button" className="secondary-button" onClick={()=>ask(true)}>{tr('Delete profile')}</button>}
    </div>}
  </>;
}
