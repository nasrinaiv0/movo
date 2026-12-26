import React, { useEffect, useRef, useState } from 'react';
import { Sheet, Toggle } from '../../components/ui';
import Icon from '../../components/Icon';
import { t as tr } from '../../lib/i18n';
import { usePillGlide } from '../../lib/pillGlide';
import { nativePlatform } from '../../lib/platform';
import { KNOWN_CURRENCIES } from '../../lib/fx';
import { allowances } from '../access';
import { signFor } from '../Companion';
import { useFrame } from '../finance/frame';
import { storePersonal, usePersonal } from '../personal';
import { accents, cardIds, categories, cleanConfig, dated, destination, detailed, mixParts, mostTiles, named, patterns, periods, ranges, scoped,
  signs, sizes, themes, tileIds, tilesOf, titleOf, widgetAccess } from './catalog';
import { mixOf, widgetModel } from './data';
import { publicCategory } from './text';
import { privacyRequired, supportsWidgets, getSurfaceStatus } from './bridge';
import Preview from './Preview';
import { drawsDetail } from './DetailPreview';
import SessionForm from './SessionForm';
import { useSession, endTime } from './useSession';
import './gallery.css';

const names=()=>({
  system:tr('System'),light:tr('Light'),dark:tr('Dark'),tinted:tr('Tinted'),transparent:tr('Transparent'),
  today:tr('Today'),week:tr('This week'),month:tr('This month'),lastMonth:tr('Last month'),year:tr('This year'),
  bars:tr('Bars'),line:tr('Line'),tiles:tr('Tiles'),small:tr('Small'),medium:tr('Medium'),large:tr('Large'),
  extra:tr('Extra large'),lock:tr('Lock Screen'),leaf:tr('Green'),sky:tr('Blue'),berry:tr('Purple'),clay:tr('Orange'),
});
const availableCards=(settings)=>settings?.cards&&typeof settings.cards==='object'&&!Array.isArray(settings.cards)?settings.cards:{};
const makeTitle=s=>tr(s[0].toUpperCase()+s.slice(1));

function Field({label,name,values,value,onChange}) {
  const options=values.map(x=>Array.isArray(x)?x:[x,names()[x]||x]);
  const missing=!options.some(([id])=>value===id);
  return <label className="wg-field"><span>{label}</span>
    <select value={value} onChange={e=>onChange({[name]:e.target.value})}>
      {missing&&<option value={value} disabled>{tr('No data yet')}</option>}
      {options.map(([key,title])=><option value={key} key={key}>{title}</option>)}
    </select>
  </label>;
}
function Switch({label,value,onChange,disabled=false}) {
  return <div className="wg-switch"><span>{label}</span><Toggle label={label} checked={value} disabled={disabled} onChange={onChange}/></div>;
}

/** Several to pick from. The last one stays: an empty widget has nothing to show. */
function Picks({label,all,chosen,most=all.length,nameOf,onChange}) {
  return <div className="wg-parts" role="group" aria-label={label}>{all.map(key=>{
    const on=chosen.includes(key);
    return <button type="button" key={key} aria-pressed={on} disabled={on?chosen.length===1:chosen.length>=most}
        onClick={()=>onChange(all.filter(other=>other===key?!on:chosen.includes(other)))}>
      {on&&<Icon name="check" size={15}/>}{nameOf(key)}</button>;
  })}</div>;
}
function Parts({c,x,update}) {
  return <><Picks label={titleOf('mix')} all={mixParts.filter(key=>widgetAccess(key,c.entitlement))} chosen={mixOf(c,x)}
    nameOf={titleOf} onChange={parts=>update({parts})}/>
  <Switch label={tr('Shuffle')} value={x.shuffle} onChange={shuffle=>update({shuffle})}/></>;
}
const Tiles=({x,update})=><>
  <Picks label={tr('Categories')} all={tileIds} chosen={tilesOf(x)} most={mostTiles} nameOf={publicCategory} onChange={tiles=>update({tiles})}/>
  <p>{tr('Choose up to eight. The medium size shows the first four. Grey is everything else.')}</p></>;

function Controls({id,f,c,x,update,protectedDevice}) {
  const field=(name,label,values)=><Field name={name} label={label} values={values} value={x[name]} onChange={update}/>;
  const goals=['goals','emergency','plans'].includes(id)?['goals','plans'].filter(area=>area===id||id==='emergency')
    .flatMap(area=>(f?.[area]||[]).map(g=>[area+'/'+g.id,g.name])):[];
  const groups=id==='limits'?f?.budgets.map(b=>b.category):f?.rows.filter(t=>t.type==='expense').map(t=>t.category);
  const codes=KNOWN_CURRENCIES.filter(k=>c.fx?.live&&c.fx?.rates?.[k]>0&&k!==c.base);
  const access=allowances(c.entitlement);
  const apple=detailed(),mix=id==='mix',parts=mix?mixOf(c,x):[id];
  const flow=apple&&parts.includes('flow');
  const spans=ranges.map(key=>[key,{day:tr('Days'),week:tr('Weeks'),month:tr('Months')}[key]]);
  return <>
    {mix&&<Parts c={c} x={x} update={update}/>}
    {id==='glance'&&<Tiles x={x} update={update}/>}
    <section className="wg-controls">
      {parts.some(key=>scoped.has(key))&&field('wallet',tr('Wallet'),[['',tr('All')],...(f?.accounts||[]).map(a=>[a.id,a.name])])}
      {(mix?parts.some(key=>dated.has(key)&&key!=='flow'):dated.has(id)&&!flow)&&field('period',tr('Period'),periods)}
      {flow&&field('range',titleOf('flow'),spans)}
      {(categories.has(id)||id==='limits')&&field('category',tr('Category'),[['',tr('All')],...[...new Set(groups||[])].filter(Boolean).map(name=>[name,tr(name)])])}
      {!['payday','challenge','quick','companion'].includes(id)&&
        field('currency',tr('Currency'),[['',c.base],...codes.map(code=>[code,code])])}
      {['goals','emergency','plans'].includes(id)&&field('goal',tr('Savings goal'),[['',id==='emergency'?tr('Choose a goal'):tr('Auto')],...goals])}
      {id==='payday'&&<label className="wg-field"><span>{tr('Date')}</span>
        <input type="date" min={c.today} value={x.payday} onChange={e=>update({payday:e.target.value})}/></label>}
      {field('sign',tr('Plush Zodiac'),[['',tr('Current')],...signs.slice(0,access.signs).map(s=>[s,makeTitle(s)])])}
      {field('theme',tr('Background'),themes)}
      {['spending','assets','categories','challenge','insights','safe','forecast'].includes(id)&&field('style',tr('Graph style'),patterns)}
      <div className="wg-field"><span>{tr('Accent color')}</span>
        <div className="wg-swatches" role="group" aria-label={tr('Accent color')}>
          {Object.entries(accents).map(([key,hex])=><button key={key} type="button" title={names()[key]} aria-label={names()[key]}
              aria-pressed={x.accent===key} style={{'--wg':hex}} onClick={()=>update({accent:key})}>
            {x.accent===key&&<Icon name="check" size={18}/>}</button>)}
        </div>
      </div>
    </section>
    {id==='companion'&&<Switch label={tr('Garden')} value={x.garden} onChange={garden=>update({garden})}/>}
    {id==='insights'&&<Switch label={tr('Same days last week')} value={x.insights} onChange={insights=>update({insights})}/>}
    {apple&&parts.some(key=>named.has(key))&&<Switch label={tr('Show names of shops and bills')} value={x.names} onChange={names=>update({names})}/>}
    <Switch label={tr('Show amounts')} value={!protectedDevice&&!x.privacy} disabled={protectedDevice}
      onChange={show=>update({privacy:!show})}/>
    <p>{protectedDevice?tr('Protected accounts always hide widget data.'):
      tr('Anyone who sees this screen can read visible amounts. The system may keep a preview after you hide them.')}</p>
  </>;
}

const addTip=()=>nativePlatform()==='ios'?
  tr('Hold the Home Screen, tap Edit, then Add Widget. Choose MOVO and swipe to the widget you want.'):
  tr('Hold the Home Screen, choose Widgets, then drag MOVO into place and select a card.');
function Tips({active}) {
  return <details className="wg-tips"><summary>{tr('Add widget')}</summary>
    {active?<p>{addTip()}</p>:
      <p>{tr('Preview here. Home Screen widgets need a supported MOVO app.')}</p>}
    <p>{tr('Widgets show the active account. Open MOVO to refresh. Amounts expire within one hour.')}</p>
  </details>;
}
// Spoken as written: the phrases of MOVOAppShortcuts in ios/App/App/MOVOAppIntents.swift are English only.
const siri=['Show my money flow in MOVO','Show my recent transactions in MOVO','Show my spending breakdown in MOVO',
  'Show my upcoming renewals in MOVO','Show my financial planning in MOVO','Hide my balances in MOVO'];
function SiriTips() {
  return <details className="wg-tips"><summary>{tr('Ask Siri')}</summary>
    <p>{tr('Say these in English. Siri opens the page in MOVO and never reads your amounts aloud.')}</p>
    <ul className="wg-siri" lang="en" dir="ltr">{siri.map(phrase=><li key={phrase}>“{phrase}”</li>)}</ul>
  </details>;
}

export default function Gallery({c,initial,onClose,actorLabel}) {
  const ids=cardIds(),count=ids.length;
  const settings=usePersonal(c,'widgets');
  const [session,setSession]=useState(initial==='session');
  const current=useSession(c);
  const {data:f,reason,retry}=useFrame(c);
  const cards=availableCards(settings);
  const [id,setId]=useState(ids.includes(initial)?initial:'');
  const [draft,setDraft]=useState(()=>cleanConfig(c,ids.includes(initial)?cards[initial]||{accent:Object.keys(accents)[ids.indexOf(initial)%4]}:{}));
  const [size,setSize]=useState('medium');
  const sizeRow=usePillGlide(size);
  const [tab,setTab]=useState('all');
  const tabRow=usePillGlide(tab);
  const [device,setDevice]=useState({});
  const [error,setError]=useState('');
  const [saved,setSaved]=useState('');
  const scroll=useRef(null);
  const sign=signFor(c.prefs,c.can('premiumMascots'),c.plan);
  const protectedDevice=privacyRequired(c)||!!f?.offline;
  const active=supportsWidgets()&&device.widget===true;
  const allowed=ids.filter(key=>widgetAccess(key,c.entitlement));
  const keys=tab==='saved'?ids.filter(key=>cards[key]):tab==='available'?allowed:[...allowed,...ids.filter(k=>!allowed.includes(k))];
  const x=cleanConfig(c,draft);
  const model=id?widgetModel(id,c,f,x,sign):null;
  const checked=!!(settings?.enabled&&active);
  const hide=protectedDevice||x.privacy;
  // The card itself already says it all.
  const drawn=!!model&&!hide&&drawsDetail(model);
  useEffect(()=>{
    let running=true;
    getSurfaceStatus().then(value=>{if(running)setDevice(value||{});});
    return ()=>{running=false;};
  },[]);
  const focus=()=>requestAnimationFrame(()=>{
    const region=scroll.current;
    if(!region)return;
    region.scrollTop=0;
    region.closest('[role=dialog]').scrollTop=0;
    region.querySelector('button')?.focus({preventScroll:true});
  });
  const pick=key=>{
    setSaved('');setError('');setId(key);setDraft(cleanConfig(c,cards[key]||{accent:Object.keys(accents)[ids.indexOf(key)%4]}));focus();
  };
  const change=value=>{setDraft(old=>({...old,...value}));setSaved('');setError('');};
  const save=patch=>{
    if(!settings||!storePersonal(c,'widgets',{...settings,...patch})){
      setError(tr('Could not save. Please try again.'));return false;
    }
    setError('');setSaved(tr('Saved on this device'));return true;
  };
  // One button from a card to the Home Screen. Later saves keep the person's own choice of the switch.
  const starting=active&&!checked;
  const update=()=>{
    if(!widgetAccess(id,c.entitlement))return;
    const next={...cards,[id]:{...x,privacy:protectedDevice||x.privacy}};
    if(save(starting?{cards:next,enabled:true}:{cards:next})&&starting)setSaved(addTip());
  };
  const remove=()=>{
    const next={...cards}; delete next[id];
    if(save({cards:next,enabled:settings?.enabled===true&&Object.keys(next).length>0}))pick('');
  };
  const go=(type)=>{onClose();destination(id,c,x,type);};
  if(session)return <Sheet title={tr('Spending session')} className="widget-gallery" onClose={onClose}>
    <div ref={scroll} className="wg-body">
      <SessionForm c={c} f={f} s={current} reason={reason} retry={retry} supported={device.live===true} actorLabel={actorLabel}
        onClose={onClose} back={()=>{setSession(false);focus();}}/>
    </div>
  </Sheet>;
  return <Sheet title={id?model.title:tr('Widget gallery')} className="widget-gallery" onClose={onClose}>
    <div ref={scroll} className="wg-body">
      {!id?<><div className="wg-actor"><span dir="auto">{actorLabel||tr('On this device')}</span>
        {c.openProfiles&&<button className="link-button" type="button" onClick={c.openProfiles}>{tr('Switch account')}</button>}
      </div>
      {active&&<Switch label={tr('Home Screen')} value={checked} onChange={enabled=>save({enabled})}
        disabled={!settings||!ids.some(key=>cards[key]&&allowed.includes(key))}/>}
      {active&&!Object.keys(cards).length&&<p>{tr('Save a card before turning on widgets.')}</p>}
      <div className="wg-nav wg-gallery-links"><Tips active={active}/>{detailed()&&<SiriTips/>}
        <button type="button" onClick={()=>{setSession(true);focus();}}>
          {tr('Spending session')}{current?' · '+endTime(c,current.expires):''}<Icon name="chevron" size={16}/>
        </button>
      </div>
      <div className="wg-tabs" ref={tabRow} role="group" aria-label={tr('Widgets')}>
        {[['all',tr('All'),ids.length],['available',tr('Current'),allowed.length],['saved',tr('Saved'),ids.filter(key=>cards[key]).length]]
          .map(([key,title,n])=><button type="button" key={key} aria-pressed={key===tab} onClick={()=>setTab(key)}>{title} · {n}</button>)}
      </div>
      </>:<div className="wg-nav">
        <button type="button" onClick={()=>pick('')}><Icon name="back" size={18}/>{tr('Widget gallery')}</button>
        <span>{ids.indexOf(id)+1} / {count}</span>
      </div>}
      {error&&<p role="alert">{error}</p>}
      {saved&&<p role="status">{saved}</p>}
      {reason==='loading'&&<p role="status">{tr('Please wait…')}</p>}
      {reason==='incomplete'&&<button type="button" className="secondary-button" onClick={retry}>{tr('Retry')}</button>}
      {!id?<div className="wg-grid">
        {keys.map(key=>{
          const preset=Object.keys(accents)[ids.indexOf(key)%4];
          const m=widgetModel(key,c,f,cards[key]||{accent:preset},sign);
          return <button key={key} type="button" onClick={()=>pick(key)}>
            <Preview model={m} tile chosen={!!cards[key]}/>
          </button>;
        })}
        {!keys.length&&<p>{tr('No data yet')}</p>}
      </div>:<>
        <div className="wg-tabs wg-size" ref={sizeRow} role="group" aria-label={tr('Preview')}>
          {sizes.map(key=><button type="button" key={key} aria-pressed={key===size} onClick={()=>setSize(key)}>{names()[key]}</button>)}
        </div>
        <Preview model={model} size={size} hide={hide&&model.state==='ready'}/>
        {model.state==='locked'?<button className="secondary-button" type="button" onClick={c.openPlans}>{tr('View plans')}</button>:<>
          {model.state==='ready'&&<div className="wg-more">
            {!drawn&&<div><span>{tr('Preview')} · {tr('On this device')}</span><b dir="auto">{model.primary}</b></div>}
            {!drawn&&model.local?.map(([name,n],i)=><div key={i}><span dir="auto">{name}</span><b dir="auto">{n}</b></div>)}
            {model.estimate&&<small>{tr('Estimate')} · {tr('Exchange rates')} {model.asOf}</small>}
          </div>}
          <Controls id={id} f={f} c={c} x={x} update={change} protectedDevice={protectedDevice}/>
          <div className="wg-actions">
            <button className="primary-button" type="button" disabled={!settings} onClick={update}>
              {starting?tr('Show on Home Screen'):tr('Save')}</button>
            {cards[id]&&<button type="button" className="secondary-button" onClick={remove}>{tr('Remove')}</button>}
          </div>
          {id==='quick'?<div className="wg-actions">
            <button type="button" className="secondary-button" onClick={()=>go('expense')}>{tr('Expense')}</button>
            <button type="button" className="secondary-button" onClick={()=>go('income')}>{tr('Income')}</button>
          </div>:id!=='mix'&&<button type="button" className="link-button" onClick={()=>go()}>{tr('View')} · {model.title}</button>}
        </>}
        <div className="wg-foot">
          <button type="button" onClick={()=>pick(ids[(ids.indexOf(id)+count-1)%count])}>{tr('Previous')}</button>
          <button type="button" onClick={()=>pick(ids[(ids.indexOf(id)+1)%count])}>{tr('Next')}</button>
        </div>
      </>}
    </div>
  </Sheet>;
}
