import React, { useLayoutEffect, useRef, useState } from 'react';
import { Sheet } from '../../components/ui';
import Icon from '../../components/Icon';
import { t as tr } from '../../lib/i18n';
import { allowances } from '../access';
import { useFrame } from '../finance/frame';
import { currentFrame } from '../widgets/packet';
import { Data, Hero, Premium, dateText } from './ui';
import Weather from './Weather';
import Machine from './Machine';
import Purchase from './Purchase';
import Twin from './Twin';
import Rescue from './Rescue';
import Goals from './Goals';
import Review from './Review';
import Garden from './Garden';
import useActivity from '../useActivity';
import './lab.css';
import './world.css';

function areas(){
  return [
    ['weather',tr('Money weather'),'sun',Weather],
    ['garden',tr('Garden'),'spark',Garden],
    ['review',tr('Monthly review'),'book',Review],
    ['rescue',tr('Rescue mode'),'shield',Rescue],
    ['goals',tr('Life goals map'),'target',Goals],
    ['purchase',tr('Purchase impact'),'cart',Purchase],
    ['machine',tr('Time machine'),'clock',Machine,'simulations'],
    ['twin',tr('Digital twin'),'layers',Twin,'twin'],
  ];
}

function Index({c,f,go,access}){
  return <>
    <Hero c={c} title={tr('Available balance')} amount={f.money(f.cash)} caption={dateText(f.today,c.lang?.locale,true)} mood="reading"/>
    <div className="lab-tools">
      {areas().map(([key,name,icon,,grant])=><button type="button" key={key} onClick={()=>go(key)}>
        <span><Icon name={icon} size={23}/><Icon name={grant&&!access[grant]?'lock':'chevron'} size={16}/></span>
        <strong>{name}</strong>
      </button>)}
    </div>
    <Data rows={[[tr('Net worth'),f.money(f.worth)],[tr('Savings goals'),f.money(f.reserved)]]}/>
  </>;
}

export function Tools({c,f,initial,onClose,actorLabel,reason,retry}){
  const [area,setArea]=useState(initial==='retire'?'machine':initial);
  const [transfer,setTransfer]=useState(null);
  const go=(name,values)=>{
    setTransfer(values&&f?{values,owner:f.owner,epoch:f.epoch,code:f.code,today:f.today}:null);
    setArea(name);
  };
  const handoff=currentFrame(c,transfer)?transfer.values:undefined;
  const access=allowances(c.entitlement);
  const index=areas().find(row=>row[0]===area);
  const [key,title,,Screen,grant]=index||['index',tr('Money lab')];
  const host=useRef(null);
  const mode=useActivity(host,c.prefs?.mascotPaused===true);
  const previous=useRef(key);
  useLayoutEffect(()=>{
    if(previous.current===key)return;
    previous.current=key;
    const sheet=host.current?.closest('.money-lab');
    if(sheet)sheet.scrollTop=0;
    host.current?.focus({preventScroll:true});
  },[key]);
  const valid=currentFrame(c,f);
  return <Sheet title={title} className="money-lab" onClose={onClose}>
    <div className={'lab-body world-'+mode} ref={host} tabIndex={-1} role="group" aria-label={title}>
      <div className="lab-nav">
        {index&&<button type="button" onClick={()=>go('index')}><Icon name="back" size={18}/>{tr('Money lab')}</button>}
        <span dir="auto">{actorLabel||tr('On this device')} · {c.base}</span>
      </div>
      {reason==='loading'?<p role="status">{tr('Please wait…')}</p>:!valid?
        <button type="button" className="secondary-button" onClick={retry}>{tr('Retry')}</button>:
        <>
          {f.offline&&<p className="lab-feedback">{tr('Offline')}</p>}
          {f.converted&&<p>{tr('Exchange rates')} · {f.rateDate?dateText(f.rateDate,c.lang?.locale,true):tr('Estimated')}</p>}
          {!index?<Index c={c} f={f} go={go} access={access}/>:
            grant&&!access[grant]&&area!=='twin'?<Premium c={c}/>:
              <Screen key={[key,f.epoch,f.owner,f.code,f.today,access.edition].join('/')}
                c={c} f={f} go={go} access={access} initial={initial} handoff={handoff}/>}
          <small>{tr('Projections never change your records.')}</small>
        </>}
    </div>
  </Sheet>;
}

export default function Lab(props){
  const {data:f,reason,retry}=useFrame(props.c);
  return <Tools {...props} f={f} retry={retry} reason={reason}/>;
}
