import React, {useEffect, useMemo, useRef, useState} from 'react';
import { t as tr } from '../../lib/i18n';
import Companion from '../Companion';
import useActivity from '../useActivity';
import { personal, storePersonal, usePersonal } from '../personal';
import { currentFrame } from '../widgets/packet';
import { growing, landscape, ornaments, seasons } from '../finance/garden';
import { Data, Goal, Segments, Select, calc } from './ui';
import GardenArt from './GardenArt';
import './garden.css';

// Synthesise a quiet stream on this device. No tracks, microphone or network.
function Brook({live}){
  const sound=useRef(null);
  const [state,set]=useState('off');
  const stop=()=>{
    const ctx=sound.current;
    sound.current=null;
    if(ctx&&ctx.state!=='closed')ctx.close().catch(()=>{});
  };
  useEffect(()=>()=>stop(),[]);
  useEffect(()=>{if(!live){stop();set('off');}},[live]);
  const toggle=async()=>{
    if(sound.current){stop();set('off');return;}
    if(!live||document.hidden)return;
    let ctx;
    try{
      const Audio=window.AudioContext||window.webkitAudioContext;
      ctx=new Audio();sound.current=ctx;
      const audio=ctx.createBuffer(1,ctx.sampleRate*4,ctx.sampleRate);
      const channel=audio.getChannelData(0);
      for(let i=0;i<channel.length;i++)channel[i]=Math.random()*2-1;
      const noise=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gain=ctx.createGain();
      noise.buffer=audio;noise.loop=true;filter.type='lowpass';filter.frequency.value=890;
      gain.gain.value=0;gain.gain.linearRampToValueAtTime(.09,ctx.currentTime+.8);
      const lfo=ctx.createOscillator(),depth=ctx.createGain();
      lfo.frequency.value=.19;depth.gain.value=260;lfo.connect(depth).connect(filter.frequency);
      noise.connect(filter).connect(gain).connect(ctx.destination);noise.start();lfo.start();
      await ctx.resume();
      if(sound.current===ctx)set('on');
    }catch{
      if(!ctx||sound.current===ctx){stop();set('error');}
    }
  };
  return <>
    <button type="button" className="lab-simple" disabled={!live} aria-pressed={state==='on'} onClick={toggle}>
      {state==='on'?tr('Stop sound'):tr('Stream sounds')}</button>
    {state==='error'&&<p role="status">{tr('Audio unavailable')}</p>}
  </>;
}

const decor=()=>[tr('Bench'),tr('Lantern'),tr('Bridge'),tr('Kite'),tr('Arch'),tr('Monument')];
const seasonNames=()=>[tr('Spring'),tr('Summer'),tr('Autumn'),tr('Winter')];
export default function Garden({c,f,go,access}){
  const host=useRef(null),prefs=usePersonal(c,'garden');
  const [failed,fail]=useState(false);
  const mode=useActivity(host,!!c.prefs?.mascotPaused);
  const [hour,time]=useState(()=>new Date().getHours());
  const [play,tap]=useState(0);
  const model=useMemo(()=>prefs&&calc(()=>growing(f,prefs)),[f,prefs]);
  const save=patch=>{
    const ok=currentFrame(c,f)&&prefs&&model&&storePersonal(c,'garden',{...prefs,...patch,earned:model.earned});
    fail(!ok);
  };
  useEffect(()=>{
    if(!model?.changed||!currentFrame(c,f)||document.hidden)return;
    // Fold the latest on-device achievements in before writing, including changes in another tab.
    try{
      const latest=personal(c,'garden');
      if(latest)fail(!storePersonal(c,'garden',{...latest,earned:growing(f,latest).earned}));
    }catch{fail(true);}
  },[model,c,f]);
  useEffect(()=>{
    if(mode!=='live')return;
    const update=()=>time(new Date().getHours());
    update();
    const timer=setInterval(update,60000);
    return ()=>clearInterval(timer);
  },[mode]);
  if(!model)return <p role="alert">{tr('Unable to load data.')}</p>;
  const {earned:e,goals,trophies,chosen}=model;
  const {season,night}=landscape(f.today,hour,access.platinum&&prefs.season,access.platinum&&prefs.light);
  const title=decor(),calendar=seasonNames();
  const hidden=prefs.hidden||[];
  const action=play?['garden','waving','celebrate','happy'][play%4]:night?'sleeping':'garden';
  return <>
    <section className={'lab-garden scene-'+mode} ref={host} aria-label={tr('Garden')}>
      <GardenArt season={season} night={night} earned={e} chosen={chosen}/>
      <button type="button" className="garden-actor" aria-label={tr('Play with your companion')} onClick={()=>tap(n=>n+1)}>
        <Companion prefs={c.prefs} premium={c.can('premiumMascots')} plan={c.plan} action={action}
          play={play} size={184} suspended={mode==='suspended'}/>
      </button>
    </section>
    <div className="lab-meta"><span>{calendar[seasons.indexOf(season)]} · {night?tr('Night'):tr('Day')}</span>
      <Brook live={mode==='live'}/></div>
    {failed&&<p role="alert">{tr('Could not save. Please try again.')}</p>}
    <Data rows={[[tr('Trees'),e.trees],[tr('Homes'),e.houses],[tr('Flowers'),e.flowers],
      [tr('Shelter'),e.shelter+' / 2'],[tr('Restored meadow'),e.restored+' / 4']]}/>
    <p>{tr('Savings grow trees. Reaching goals adds homes. Your garden keeps its best progress on this device.')}</p>
    {goals.length>0&&<Goal f={f} label={tr('Emergency fund')} value={prefs.shelter||''} onChange={shelter=>save({shelter})}/>}
    <details open><summary>{tr('Decorations')} · {trophies.length} / {ornaments.length}</summary>
      <p>{tr('Flowers reflect months within current limits. Reducing loan principal restores the meadow.')}</p>
      <div className="lab-grid">{ornaments.map((id,i)=><label className="world-check" key={id}>
        <input type="checkbox" checked={chosen.includes(id)} disabled={!trophies.includes(id)}
          onChange={()=>save({hidden:hidden.includes(id)?hidden.filter(k=>k!==id):[...hidden,id]})}/>
        {title[i]}{!trophies.includes(id)&&' · '+model.score+'/'+[1,2,4,6,8,12][i]}
      </label>)}</div>
    </details>
    {access.platinum&&<details><summary>{tr('Scenery')}</summary><div className="lab-stack">
      <Select label={tr('Season')} options={[[ '',tr('Automatic')],...seasons.map((s,i)=>[s,calendar[i]])]}
        value={prefs.season||''} onChange={season=>save({season})}/>
      <Segments label={tr('Lighting')} options={[[ '',tr('Automatic')],['day',tr('Day')],['night',tr('Night')]]}
        value={prefs.light||''} onChange={light=>save({light})}/>
    </div></details>}
    {goals.length>0&&<div className="lab-stack"><h3>{tr('Savings goals')}</h3>
      {goals.map(g=><button key={g.key} className="lab-simple garden-goal" type="button"
        onClick={()=>go('goals',{goal:g.key})}><bdi>{g.name}</bdi><bdi>{f.money(g.saved)}</bdi></button>)}</div>}
    <button type="button" className="secondary-button" onClick={()=>go('goals')}>{tr('Life goals map')}</button>
  </>;
}
