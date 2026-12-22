// Loopback only. Render real Home and mascot controls using fictional preferences and a synthetic plan.
import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import '../../src/App.css';
import '../../src/Elevation.css';
import '../../src/AdaptiveLayout.css';
import '../../src/DeviceLayout.css';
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
import { HomeHeroPicker, SceneryPicker } from '../../src/screens/Settings';
const query = new URLSearchParams(location.search);
const tier = query.get('tier') || 'pro_plus';
const theme = query.get('theme') || 'dark';
const sign = query.get('sign') || 'scorpio';
const now = new Date('2026-12-12T03:00:00Z');
const noop = () => {};

function Fixture() {
  const [form, setForm] = useState({ amount: '50', merchant: 'Tea', transaction_type: 'expense', category: 'food:other',
    occurred_at: '2026-12-12', time: '10:10', account_id: '' });
  const [tx, setTx] = useState(query.has('transaction') ? 'form' : null);
  const [prefs, setPrefs] = useState({ homeHero: query.get('hero') || 'plain', scenery: '', sceneryVisibility: 45, matchMascot: !query.has('off'), mascotPaused: query.has('paused'),
    mascotStyle: query.has('normal') ? 'ram' : (query.has('plush') ? 'plush:' : 'galaxy:') + sign, accent: 'purple', theme, fontSize: query.get('font') || 'normal',
    layouts: { home: { hidden: ['planning','flow','budgets','subscriptions','spending','recent',
      ...(query.has('compact') ? ['balance'] : [])] } },
  });
  const c = { prefs, setPref: (key, value) => setPrefs(prev => ({...prev, ...appearancePatch(prev, key, value, allowed)})),
    homeMonthKey: '2026-12', homeYears: [2026], setHomeMonthKey: noop, refDate: now, homeRefDate: now, user: { firstName: query.get('name') || 'Alex', initial: 'A' },
    show: true, setShow: noop, txs: [], recent: [], breakdown: {data: []},
    deltas: {}, go: noop, openSearch: noop, stats: { balance: 13450, trend: [1,2,3], income: 15000, savings: 13450, expenses: 1550 },
    budgetList: [{category: 'Meals', monthly_limit: 3000, percent: Number(query.get('spent') || 65)}] };
  const layout = innerWidth < 640 ? 'phone' : innerWidth < 1100 ? 'tablet' : 'desktop';
  const plan = {tier, active: true, expiresAt: query.has('expired') ? '2001-01-01' : '2099-01-01'};
  const allowed = canUseFeature(plan, 'premiumMascots');
  const scene = mascotTheme(prefs, allowed);
  const rgb = scene?.color.slice(1).match(/../g).map(n=>parseInt(n,16)).join(',');
  return <PlanProvider entitlement={plan} onUpgrade={feature => { window.upgrade = feature; }}>
    <div className={'movo-app plan-' + tier + ' theme-' + theme + (scene ? ' accent-custom' : ' accent-purple') + ' layout-' + layout + mascotClasses(scene, prefs.mascotPaused)}
      dir={query.has('rtl') ? 'rtl' : 'ltr'} style={scene ? {'--font-scale':query.get('scale') || '1','--accent':scene.color,'--accent-rgb':rgb,'--accent-ink':readableAccent(scene.color,theme === 'dark'),'--on-accent':contrastTextForAccent(scene.color)} : {}}>
      <div className="app-shell"><MascotAtmosphere scene={scene} paused={prefs.mascotPaused === true}/><main className="screen" data-view={query.has('settings') ? 'Settings' : 'Home'}>
        {query.has('settings') ? <><HomeHeroPicker c={c}/><SceneryPicker c={c}/></> : query.has('loading') ? <Skeleton lines={5} figure/> : <Home c={c}/>}
      </main>
        {tx && tx !== 'saved' && <TransactionSheet form={form} setForm={setForm} accounts={[]} cloudMode={false}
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
