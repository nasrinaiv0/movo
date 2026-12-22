// Actual application components, local fictional state, no owner session or production connection.
import React, {useState} from 'react';
import {createRoot} from 'react-dom/client';
import {ChristmasBonnetContext} from '../../src/components/ChristmasBonnet';
import {PlushPortrait, PlushCollection, resolveHomeMascot} from '../../src/components/PlushMascots';
import AriesMascot from '../../src/components/AriesMascot';
import {ZodiacSignInRow} from '../../src/components/ZodiacMascots';
import OwnerExperience from '../../src/owner/OwnerExperience';
import {DEFAULTS, SEASON_IDS} from '../../src/lib/appConfigRules';
import {SEASONS} from '../../src/lib/seasonalThemes';
import {ZODIAC} from '../../src/lib/homeHero';
import '../../src/App.css';
import '../../src/Elevation.css';
import '../../src/AdaptiveLayout.css';
import '../../src/owner/OwnerStudio.css';
import '../../src/owner/OwnerConsole.css';
const params = new URLSearchParams(location.search);
const mode=params.get('mode')==='dark'?'dark':'light';
const settings=()=>Object.fromEntries(['seasonal_theme','announcement','review_prompt','loading_screen'].map(k=>[k,{value:DEFAULTS[k],updatedAt:null}]));
function Fixture(){
 const [enabled,setEnabled]=useState(true),[config,setConfig]=useState(settings),[applied,setApplied]=useState('');
 if(params.has('owner'))return <div className="occ-root"><OwnerExperience payload={{status:'ready',settings:config}} request={async b=>{window.lastSave=b;const updatedAt='2026-12-05T10:00:00.000Z';setConfig(v=>({...v,[b.key]:{value:b.value,updatedAt}}));return {updatedAt};}} refresh={()=>{}}/></div>;
 return <div className={'movo-app theme-'+mode+' accent-green'} style={{padding:12,minHeight:'100vh'}}><ChristmasBonnetContext.Provider value={enabled}>
 <button id="toggle" onClick={()=>setEnabled(v=>!v)}>Toggle hats</button>
 <section id="costume-lineup" style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,140px),1fr))',gap:8,margin:'12px auto',maxWidth:1100}}>
 {SEASON_IDS.map(id=><ChristmasBonnetContext.Provider key={id} value={enabled && id}>
    <figure style={{textAlign:'center',margin:0}}><AriesMascot size={134} animated={false}/>
      <figcaption style={{fontSize:13}}>{SEASONS[id].name}</figcaption>
    </figure>
 </ChristmasBonnetContext.Provider>)}
 </section>
 <section id="gallery" style={{display:'grid',gridTemplateColumns:'repeat(3,minmax(0,1fr))',gap:6,maxWidth:780,margin:'auto'}}>
 {ZODIAC.flatMap(({id,name})=>['calm','happy','concerned'].map(expression=><figure key={id+expression} style={{margin:0,minWidth:0,textAlign:'center'}} data-card={id+'-'+expression}><PlushPortrait mascot={resolveHomeMascot('plush:'+id,true).plush} expression={expression} lookAt/><figcaption style={{fontSize:11}}>{name} · {expression}</figcaption></figure>))}
 </section>
 <div id="classic"><AriesMascot size={120} animated={false}/></div><ZodiacSignInRow/>
 <div id="picker" style={{maxWidth:480,margin:'auto'}}><PlushCollection canUsePremium={false} onApply={setApplied} onCancel={()=>{}} onOpenPlans={()=>setApplied('locked')}/><output>{applied}</output></div>
 </ChristmasBonnetContext.Provider></div>;
}
createRoot(document.getElementById('root')).render(<Fixture/>);
