// Isolated component test only. No login, entitlement endpoint, or ledger adapter.
import React from 'react';
import {createRoot} from 'react-dom/client';
import '../../src/App.css';
import '../../src/AdaptiveLayout.css';
import '../../src/Workspace.css';
import {setLanguage,loadLanguage} from '../../src/lib/i18n';
import {initialiseFinanceVault} from '../../src/lib/financeVault';
import {currencyText} from '../../src/companion/units';
import {Tools} from '../../src/companion/lab/Lab';

const now='2026-10-15';
const expiresAt='2099-01-01T00:00:00Z';
const entitlement={active:true,tier:'pro_plus',expiresAt,companion:{edition:'platinum',expiresAt}};
const opts=new URLSearchParams(location.search);
const lang=setLanguage(opts.get('lang')||'en');
const theme=opts.has('dark')?'dark':'light';
const layout=innerWidth>=1024?'desktop':innerWidth>=768?'tablet':'phone';
const c={lang,entitlement,plan:'pro_plus',prefs:{companionMode:'studio',mascotPaused:opts.has('paused')},
  show:true,workspaceReady:true,workspaceEpoch:1,profileCurrent:()=>true,can:()=>true,base:'PHP',today:now};
const f={owner:null,epoch:1,code:c.base,today:now,cash:2245700,assets:8400000,debt:200000,worth:8200000,
  reserved:1000000,plans:[],loans:[{original:500000,remaining:200000,id:"test-loan",name:"Test loan"}],budgets:[{category:'Dining',name:'Dining',limit:900000,left:753000,spent:147000}],
  money:n=>currencyText(n,c.base,lang.locale),goals:[
    {id:'trip',name:'Test trip',target:5000000,saved:1000000,due:'2027-05-01'},
    {id:'done',name:'Test goal',target:100000,saved:100000,due:'2026-10-15'},
  ],obligations:[
    {id:'test-bill',day:'2026-10-16',name:'Music',due:35000,sub:true},
    {id:'test-rent',day:'2026-11-01',name:'Rent',due:900000,sub:false},
  ],rows:Array.from({length:6},(_,i)=>[
    {day:'2026-0'+(i+4)+'-01',type:'income',amount:3750000,merchant:'Studio pay'},
    {day:'2026-0'+(i+4)+'-02',type:'expense',amount:900000,merchant:'Rent',category:'Housing'},
    {day:'2026-0'+(i+4)+'-08',type:'expense',amount:750000+i*10000,merchant:'Test cafe',category:'Dining'},
    {day:'2026-0'+(i+4)+'-09',type:'expense',amount:450000,merchant:'Test train',category:'Travel'},
  ]).flat().concat([
    {day:'2026-10-02',type:'income',amount:4100000,merchant:'Test pay'},
    {day:'2026-10-03',type:'expense',amount:147000,category:'Dining',merchant:'Test cafe'},
    {day:'2026-10-04',type:'expense',amount:35000,category:'Music',merchant:'Test music',subscription:true},
    {day:'2026-10-12',type:'expense',amount:1450000,category:'Travel',merchant:'Test rail'},
  ])};
Promise.all([loadLanguage(),initialiseFinanceVault()]).then(()=>{
  createRoot(document.querySelector('#root')).render(
    <div className={'movo-app theme-'+theme+' accent-green layout-'+layout} lang={lang.code} dir={lang.dir}
      style={{'--accent-ink':theme==='dark'?'#98e3bb':'#106540','--accent':'#147147','--on-accent':'white'}}>
      <Tools initial={opts.get('area')||'index'} c={c} f={f} actorLabel="Sample data" onClose={()=>{}}/>
    </div>);
});
