import React from 'react';
import Icon from '../../components/Icon';
import { t as tr } from '../../lib/i18n';
import { PLAN_LABELS } from '../../lib/planAccess';
import { plushPicture } from '../../components/PlushMascots';
import { atlases, poseFor, poseStyle } from './poses';
import { accents, widgetTier } from './catalog';
import DetailPreview, { drawsDetail } from './DetailPreview';

const symbols={daily:'sun',flow:'exchange',worth:'bank',spending:'chart',recent:'list',quick:'receiptAdd',
  assets:'wallet',goals:'goal',limits:'limits',plans:'planning',bills:'calendarClock',renewals:'renew',debt:'card',
  emergency:'shield',payday:'clock',safe:'coin',investments:'stocks',calendar:'calendar',categories:'layers',
  heatmap:'grid',challenge:'target',insights:'spark',forecast:'cloud',companion:'face',
  planning:'planning',mix:'grid',glance:'chart'};
export function Plot({values,style,paired}) {
  if(!values?.length||(!values.some(Boolean)&&style!=='tiles'&&values.length>1))return null;
  if(values.length===1)return <span className="wg-meter" aria-hidden="true"><i style={{width:values[0]+'%'}}/></span>;
  if(style==='tiles')return <span className="wg-tiles" dir="ltr" aria-hidden="true">
    {values.map((n,i)=><i key={i} style={{opacity:n ? .24+n*.0076 : .09}}/>)}
  </span>;
  if(style==='line'&&!paired) {
    const points=values.map((v,i)=>(i*150/(values.length-1))+','+(36-v*.34)).join(' ');
    return <svg className="wg-plot" viewBox="0 0 150 40" preserveAspectRatio="none" aria-hidden="true">
      <polygon points={'0,40 '+points+' 150,40'} fill="currentColor" opacity=".09"/>
      <polyline points={points} fill="none" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round"/>
    </svg>;
  }
  return <span className="wg-bars" dir="ltr" aria-hidden="true">
    {values.map((v,i)=><i key={i} style={{height:v+'%',opacity:paired&&i%2 ? .46 : 1}}/>)}
  </span>;
}

export function FixedPose({sign,pose}) {
  const [ready,setReady]=React.useState('');
  React.useEffect(()=>{
    let mounted=true;
    const image=new Image();
    image.onload=()=>{if(mounted)setReady(sign);};
    image.src=atlases[sign]||atlases.aries;
    return ()=>{mounted=false;image.onload=null;};
  },[sign]);
  const style=ready===sign?poseStyle(sign,pose):
    {backgroundImage:'url('+plushPicture(sign)+')',backgroundSize:'contain'};
  return <span className="wg-pose" aria-hidden="true" style={style}/>;
}

export default function Preview({model:m,size='small',hide=false,tile=false,chosen=false}) {
  const locked=m.state==='locked';
  const ready=m.state==='ready'&&!hide;
  const big=['large','extra'].includes(size);
  const lock=size==='lock';
  const pose=poseFor(m,ready);
  if(!tile&&!lock&&ready&&drawsDetail(m))return <span className={'wg-face wd-face wg-'+m.theme+' wg-'+size+(chosen?' wg-chosen':'')}
    style={{'--wg':accents[m.accent]}}><DetailPreview model={m} size={size}/></span>;
  // Hidden amounts leave the categories, as on the Home Screen: they still start an expense there.
  if(!tile&&!lock&&hide&&m.days?.length&&size!=='small')return <span className={'wg-face wd-face wg-'+m.theme+' wg-'+size}
    style={{'--wg':accents[m.accent]}}><DetailPreview model={m} size={size} hide/></span>;
  return <span className={'wg-face wg-'+m.theme+' wg-'+size+(tile?' wg-tile':'')+(chosen?' wg-chosen':'')}
      style={{'--wg':accents[m.accent]}}>
    <span className="wg-top">
      <span>{m.title}</span>
      {locked?<Icon name="lock" size={15}/>:chosen?<Icon name="check" size={16}/>:null}
    </span>
    <span className="wg-center">
      {tile&&<span className="wg-feature-icon" aria-hidden="true"><Icon name={symbols[m.key]} size={21}/></span>}
      <span className="wg-number">
        {ready?<><strong dir="auto">{m.estimate?'≈ ':''}{m.primary}</strong>
          {!lock&&m.secondary&&<small dir="auto">{m.secondary}</small>}</>:
          <strong>{locked?(widgetTier(m.key)==='pro'?PLAN_LABELS.pro:'Platinum 2.0'):
            hide?'••••••':m.state==='empty'?tr('No data yet'):tr('Please wait…')}</strong>}
      </span>
      <FixedPose sign={m.sign} pose={pose}/>
    </span>
    {!lock&&ready&&<Plot values={m.points} style={m.style} paired={['flow','daily','worth'].includes(m.key)}/>}
    {ready&&(big||size==='medium')&&m.detail&&<small dir="auto">{m.detail}</small>}
    {ready&&big&&m.asOf&&<small>{tr('Exchange rates')} · {m.asOf}</small>}
    {ready&&big&&<small>{tr('Preview')} · MOVO</small>}
  </span>;
}
