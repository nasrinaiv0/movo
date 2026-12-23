import React from 'react';
import {createRoot} from 'react-dom/client';
import '../../src/App.css';
import '../../src/AdaptiveLayout.css';
import '../../src/Workspace.css';
import {loadLanguage,setLanguage} from '../../src/lib/i18n';
import {ConfirmHost} from '../../src/components/ConfirmDialog';
import FinancialPlanning from '../../src/screens/FinancialPlanning';
import {owner} from './owed-data';
const query=new URLSearchParams(location.search);
const dark=query.has('dark'),layout=innerWidth>=768?'tablet':'phone';
const lang=setLanguage(query.get('lang')||'en');
const c={session:{user:{id:owner}},base:'PHP',show:true,cloudMode:true,workspaceReady:true,workspaceEpoch:1,
  can:key=>key==='cloudWrite',profileCurrent:()=>true,toBase:v=>v,prefs:{},planTab:'owed',lang,
  accountsView:[{id:'cash',name:'Sample cash',currency:'PHP',balance:5050,account_type:'cash'}],
  subscriptions:[],go:()=>{},refreshFinance:async()=>{}};
loadLanguage().then(()=>{
  createRoot(document.querySelector('#root')).render(<div lang={lang.code} dir={lang.dir}
    className={'movo-app accent-green theme-'+(dark?'dark':'light')+' layout-'+layout}
    style={{'--on-accent':'white','--accent':'#147147','--accent-ink':dark?'#98e3bb':'#106540'}}>
    <div className="app-shell"><main className="screen">
      <ConfirmHost><FinancialPlanning c={c}/></ConfirmHost>
    </main></div>
  </div>);
});
