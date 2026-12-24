import React, { useState } from 'react';
import Icon from '../../components/Icon';
import { t as tr } from '../../lib/i18n';
import { categoryColor, lineIcons } from './looks';
import { FixedPose, Plot } from './Preview';

// The iPhone cards as ios/App/MOVOWidgets/Cards.swift draws them, for the gallery in the app.
const totals=new Set(['categories','bills','renewals']);
const counts=(key,size)=>size!=='small'&&(totals.has(key)||(key==='flow'&&size==='medium'));
const most={small:2,medium:3,large:6,extra:6};
export const drawsDetail=m=>m.state==='ready'&&(m.items?.length>0||m.parts?.length>0||m.days?.length>0);

function Bars({points,labels}) {
  return <span className="wd-bars" aria-hidden="true">
    {Array.from({length:points.length/2},(_,i)=><i key={i}>
      <span><b data-tone="in" data-empty={!points[i*2]||undefined} style={{height:points[i*2]+'%'}}/>
        <b data-tone="out" data-empty={!points[i*2+1]||undefined} style={{height:points[i*2+1]+'%'}}/></span>
      {labels&&<small>{labels[i]}</small>}
    </i>)}
  </span>;
}
// The dash and its gap make one whole turn, or a slice at the top would lose its first part.
const dash=length=>length+' '+(100-length);
function Donut({items,children}) {
  // Whole percentages, so a circle of 100 units needs no other sums. Rounded slices of nothing keep a hairline.
  let start=0;
  return <span className="wd-donut"><svg viewBox="0 0 40 40" aria-hidden="true">
    {items.map(item=>{
      const at=start;
      start+=item.share;
      return <circle key={item.symbol} cx="20" cy="20" r="15.9155" fill="none" strokeWidth="6" style={{'--wd':categoryColor(item.symbol)}}
        strokeDasharray={dash(items.length>1?Math.max(.8,item.share-1.6):100)} strokeDashoffset={25-at}/>;
    })}
  </svg>{children}</span>;
}
function Lines({items,stacked}) {
  // Half a widget has no room beside the name, so the amount goes above it, as in Cards.swift.
  if(stacked)return items.map((item,i)=><span className="wd-line" key={i} data-tone={item.tone}>
    <strong dir="auto">{item.value}</strong><small dir="auto">{item.label}{item.note&&' · '+item.note}</small></span>);
  return items.map((item,i)=><span className="wd-line" key={i} data-tone={item.tone}>
    <span className="wd-mark" style={item.tone==='plain'||item.tone==='out'?{'--wd':categoryColor(item.symbol)}:undefined}>
      <Icon name={lineIcons[item.symbol]||'layout'} size={16}/></span>
    <span><b dir="auto">{item.label}</b>{item.note&&<small dir="auto">{item.note}</small>}</span>
    <strong dir="auto">{item.value}</strong>
  </span>);
}
function Figures({items}) {
  return <span className="wd-figures">{items.map(item=><span key={item.label} data-tone={item.tone}>
    <small>{item.label}</small><strong dir="auto">{item.value}</strong>{item.note&&<small dir="auto">{item.note}</small>}
  </span>)}</span>;
}

/** A week of spending: a bar for each day, stacked by category, as Glance.swift draws it. A tap on a bar shows that day. */
function Week({model:m,size,mascot,hide}) {
  const [at,setAt]=useState(0);
  const day=hide?null:m.days[at],shown=m.tiles.slice(0,size==='medium'?4:8),count=shown.length;
  // An amount never breaks: long ones get wider columns. All seven days count, so that a tap moves nothing.
  const longest=hide?0:Math.max(...m.days.flatMap(({values})=>values.slice(0,count).map(value=>value.length)));
  const fits=longest>13||(longest>9&&count===4)?2:longest>9?3:4,columns=Math.min(count,fits,size==='medium'||count>6?4:count>4?3:2);
  const stack=({height,shares})=>{
    const left=100-shares.slice(0,count).reduce((a,b)=>a+b,0);
    return <span className="wd-stack" style={{height:height+'%'}} data-empty={!height||undefined}>
      {shown.map((tile,i)=><i key={tile.key} style={{flexGrow:shares[i],'--wd':categoryColor(tile.key)}} data-none={!shares[i]||undefined}/>)}
      <i data-rest="" style={{flexGrow:left}} data-none={!left||undefined}/></span>;
  };
  return <>
    <span className="wd-head">{mascot}<span><b dir="auto">{day?(m.estimate?'≈ ':'')+day.total:m.title}</b>
      {day&&<small dir="auto">{tr('Out')} · {day.label}</small>}</span></span>
    <span className="wd-week">{Array.from({length:7},(_,i)=>6-i).map(i=>{
      const other=day&&m.days[i];
      return other?<button type="button" key={i} aria-pressed={i===at} aria-label={other.label+', '+other.total} onClick={()=>setAt(i)}>
        <span>{stack(other)}</span><small>{other.mark}</small></button>:<span key={i}><span>{stack({height:0,shares:[]})}</span></span>;
    })}</span>
    <span className="wd-picks" style={{'--wd-columns':columns}}>{shown.map((tile,i)=>
      <span key={tile.key}><small><i style={{'--wd':categoryColor(tile.key)}}/><span dir="auto">{tile.label}</span></small>
        <strong dir="auto">{day?day.values[i].replace(/\u00a0/g,' '):'••••'}</strong></span>)}</span>
  </>;
}

/** One card, or one part of a mixed widget. */
export function DetailBody({model:m,size,mascot,counted,short}) {
  const {key,items=[]}=m,small=size==='small',large=size==='large'||size==='extra';
  // `counted`: the header already shows the total. `short`: half of a medium widget, which has no room for a legend.
  const total=!counted&&<strong className="wd-total" dir="auto">{m.estimate?'≈ ':''}{m.primary}</strong>;
  const legend=item=><span key={item.label} className="wd-key"><i data-tone={item.tone}/><small>{item.label}</small><strong dir="auto">{item.value}</strong></span>;
  if(!items.length)return <>{total}{m.secondary&&<small dir="auto">{m.secondary}</small>}<Plot values={m.points} style={m.style}/></>;
  if(key==='flow')return <>{total}<Bars points={m.points} labels={!small&&m.labels}/>{!short&&<span className="wd-keys">{items.map(legend)}</span>}</>;
  if(key==='categories')return <span className="wd-share" data-size={large?'large':small?'small':'medium'}>
    <Donut items={items}>{!small&&mascot}</Donut>
    <span>{items.slice(0,small?2:6).map(item=><span key={item.symbol} className="wd-slice">
      <i style={{'--wd':categoryColor(item.symbol)}}/><span>{item.label}</span>{large&&<strong dir="auto">{item.value}</strong>}<b>{item.note}</b>
    </span>)}</span>
  </span>;
  if(key==='planning')return <><small>{m.secondary}</small>{total}
    <Figures items={small?items.slice(2).filter(item=>item.tone==='alert'||item.share>0):large?items:items.slice(items.length>2?2:0)}/></>;
  return <>{small&&key!=='recent'&&total}<span className="wd-lines" data-stacked={small||undefined}><Lines stacked={small} items={items.slice(0,most[size]-(small&&key!=='recent'?1:0))}/></span></>;
}

export default function DetailPreview({model:m,size,hide=false}) {
  const mascot=<FixedPose sign={m.sign} pose="rest"/>;
  if(m.key==='glance'&&size!=='small')return <Week model={m} size={size} mascot={mascot} hide={hide}/>;
  if(m.parts) {
    const places={small:1,medium:2,large:3,extra:4}[size]||1;
    const shown=m.parts.slice(0,places);
    return <>
      <span className="wd-head">{mascot}<span><b>MOVO</b></span>{m.shuffle&&m.parts.length>1&&<Icon name="shuffle" size={16}/>}</span>
      <span className="wd-mix" data-parts={shown.length}>{shown.map((part,i)=>{
        // An extra large widget is iPad only. In this narrow preview its four parts keep the size of a half.
        const wide=places>1&&(shown.length===1||(shown.length===3&&i===0));
        return <span className="wd-part" key={part.key}><b>{part.title}</b>
          {part.state==='ready'?<DetailBody model={part} size={wide?'medium':'small'} short={size==='medium'&&!wide}/>:<small>{tr('No data yet')}</small>}
        </span>;
      })}</span>
    </>;
  }
  const centred=m.key==='categories'&&size!=='small';
  return <>
    <span className="wd-head">{!centred&&mascot}<span><b>{m.title}</b>{size!=='small'&&m.key!=='planning'&&m.key!=='recent'&&<small dir="auto">{m.secondary}</small>}</span>
      {counts(m.key,size)&&<strong className="wd-pill" dir="auto">{m.primary}</strong>}</span>
    <DetailBody model={m} size={size} mascot={centred?mascot:null} counted={counts(m.key,size)}/>
  </>;
}
