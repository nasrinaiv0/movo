// Loopback only. Render real Home and mascot controls using fictional preferences and a synthetic plan.
import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import '../../src/App.css';
import '../../src/Elevation.css';
import '../../src/AdaptiveLayout.css';
import '../../src/DeviceLayout.css';
import '../../src/Workspace.css';
import '../../src/Responsive.css';
import '../../src/screens/Settings.css';
import Home from '../../src/screens/Home';
import TransactionSheet from '../../src/components/TransactionSheet';
import LoggedBurst from '../../src/components/LoggedBurst';
import { canUseFeature } from '../../src/lib/planAccess';
import { galaxySigns, mascotTheme, mascotClasses, appearancePatch } from '../../src/lib/mascotTheme';
import { ChristmasBonnetContext } from '../../src/components/ChristmasBonnet';
import { GalaxyPortrait, MascotAtmosphere } from '../../src/components/GalaxyMascots';
import { Skeleton } from '../../src/components/ui';
import { readableAccent, contrastTextForAccent } from '../../src/lib/accentContrast';
import { PlanProvider } from '../../src/lib/PlanContext';
import { Appearance, HomeHeroPicker, SceneryPicker } from '../../src/screens/Settings';
import { TermsOfService, PrivacyPolicy } from '../../src/screens/Legal';
import Transactions from '../../src/screens/Transactions';
import { startControlGlass } from '../../src/lib/nativeControlGlass';
import { applyIosInterface } from '../../src/lib/iosInterface';
import { Capacitor } from '@capacitor/core';
const query = new URLSearchParams(location.search);
const tier = query.get('tier') || 'pro_plus';
const theme = query.get('theme') || 'dark';
const sign = query.get('sign') || 'scorpio';
const now = new Date('2026-12-12T03:00:00Z');
const noop = () => {};
const controls = query.get('controls');
if (controls) {
  // Exercise the actual iOS adapter. This fixture records only the proposed native layout.
  Capacitor.getPlatform = () => 'ios';
  Capacitor.isNativePlatform = () => true;
  document.documentElement.classList.add('ios-interface');
  applyIosInterface({supportsControlGlass:true, supportsNativeControls:true});
  window.finishMirror = startControlGlass({ setControlGlass: async payload => {
    window.mirror = payload;
    return {shown:window.ack === true};
  } });
}

function Fixture() {
  const [screen, setScreen] = useState(controls || (query.has('settings') ? 'Settings' : 'Home'));
  const [month,setMonth] = useState('');
  const [form, setForm] = useState({ amount: '50', merchant: 'Tea', transaction_type: 'expense', category: 'food:other',
    occurred_at: '2026-12-12', time: '10:10', account_id: '' });
  const [tx, setTx] = useState(query.has('transaction') ? 'form' : null);
  const [prefs, setPrefs] = useState({ homeHero: query.get('hero') || 'plain', scenery: '', sceneryVisibility: 45, matchMascot: !query.has('off'), mascotPaused: query.has('paused'),
    mascotStyle: query.has('normal') ? 'ram' : (query.has('plush') ? 'plush:' : 'galaxy:') + sign, accent: 'purple', theme, fontSize: query.get('font') || 'normal',
    glass:true, clarity:55, depth:35,
    layouts: { home: { hidden: ['planning',...(controls ? [] : ['flow']),'budgets','subscriptions','spending','recent',
      ...(query.has('compact') ? ['balance'] : [])] } },
  });
  const [show, setShow] = useState(true);
  const c = { prefs, setPref: (key, value) => setPrefs(prev => ({...prev, ...appearancePatch(prev, key, value, allowed)})),
    homeMonthKey: '2026-12', homeYears: [2026], setHomeMonthKey: noop, refDate: now, homeRefDate: now, user: { firstName: query.get('name') || 'Alex', initial: 'A' },
    show, setShow, txs: [], recent: [], breakdown: {data: []},
    subscriptionPlan:tier, setSheet:noop, openLegal:setScreen, month, setMonth, months:['2026-12'], monthTxs:[],
    monthStats:{income:0,expenses:0}, txFilter:'All', sortKey:'Date', setExpanded:noop,
    setSortKey:noop, setTxFilter:noop, deltas: {}, go: noop, openSearch: noop, stats: query.has('empty')
      ? { balance: 0, trend: [], income: 0, savings: 0, expenses: 0 }
      : { balance: 13450, trend: [1,2,3], income: 15000, savings: 13450, expenses: 1550 },
    budgetList: [{category: 'Meals', monthly_limit: 3000, percent: Number(query.get('spent') || 65)}] };
  const layout = innerWidth < 640 ? 'phone' : innerWidth < 1100 ? 'tablet' : 'desktop';
  const plan = {tier, active: true, expiresAt: query.has('expired') ? '2001-01-01' : '2099-01-01'};
  const allowed = canUseFeature(plan, 'premiumMascots');
  const scene = mascotTheme(prefs, allowed);
  const rgb = scene?.color.slice(1).match(/../g).map(n=>parseInt(n,16)).join(',');
  return <PlanProvider entitlement={plan} onUpgrade={feature => { window.upgrade = feature; }}>
    <div className={'movo-app plan-' + tier + ' theme-' + theme + (scene ? ' accent-custom' : ' accent-purple') + ' layout-' + layout + mascotClasses(scene, prefs.mascotPaused) + (controls && prefs.glass ? ' glass-on' : '')}
      dir={query.has('rtl') ? 'rtl' : 'ltr'} style={scene ? {'--font-scale':query.get('scale') || '1','--accent':scene.color,'--accent-rgb':rgb,'--accent-ink':readableAccent(scene.color,theme === 'dark'),'--on-accent':contrastTextForAccent(scene.color)} : {}}>
      <div className="app-shell"><MascotAtmosphere scene={scene} paused={prefs.mascotPaused === true}/><main className="screen" data-view={screen}>
        {screen === 'Appearance' ? <Appearance c={c}/> : screen === 'Transactions' ? <Transactions c={c}/> :
          screen === 'TermsOfService' ? <TermsOfService c={c}/> : screen === 'PrivacyPolicy' ? <PrivacyPolicy c={c}/> :
          query.has('settings') ? <><HomeHeroPicker c={c}/><SceneryPicker c={c}/></> : query.has('loading') ? <Skeleton lines={5} figure/> : <Home c={c}/>}
      </main>
        {tx && tx !== 'saved' && <TransactionSheet form={form} setForm={setForm} accounts={[]} cloudMode={false} onScan={controls ? () => { window.scan = true; } : undefined}
          busy={tx === 'pending'} error={tx === 'error' ? 'Could not save.' : ''} onClose={()=>setTx(null)}
          onSave={e => { e.preventDefault(); setTx('pending'); window.completeSave = ok => setTx(ok ? 'saved' : 'error'); }} />}
        <LoggedBurst scene={scene} id={tx === 'saved' ? 1 : undefined} onDone={noop} />
      </div>
    </div>
  </PlanProvider>;
}

function Wardrobe() {
  return <div id="wardrobe" style={{display:'grid',gridTemplateColumns:'repeat(12, 100px)',background:'#1a1634'}}>
    {['calm','happy','concerned','surprised','sit','jump','angry'].map(pose =>
      galaxySigns.map(s => <GalaxyPortrait key={s.id+pose} sign={s} pose={pose}/>))}
  </div>;
}

createRoot(document.getElementById('root')).render(
  <ChristmasBonnetContext.Provider value={query.get('costume') || query.has('festive')}>
    {query.has('wardrobe') ? <Wardrobe /> : <Fixture />}
  </ChristmasBonnetContext.Provider>);
