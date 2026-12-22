// Isolated presentation fixture with synthetic, already-scoped aggregates.
import React from 'react';
import { createRoot } from 'react-dom/client';
import '../../src/App.css';
import '../../src/Elevation.css';
import '../../src/AdaptiveLayout.css';
import '../../src/Workspace.css';
import { BriefingSheet } from '../../src/components/Briefing';
import { useBriefingActions } from '../../src/components/BriefingActions';
import { buildBriefing } from '../../src/lib/insights';
import { setLanguage } from '../../src/lib/i18n';

setLanguage('en');
const theme = location.search.includes('dark') ? 'dark' : 'light';
const layout = innerWidth >= 1100 ? 'desktop' : innerWidth >= 768 ? 'tablet' : 'phone';
const subs = { dueSoon: [{ next:'2026-12-17' }], dueSoonTotal:149 };
const briefing = buildBriefing({ refDate:new Date(2026,11,16), subs });

function Preview() {
  const controls = useBriefingActions({ owner:null, generation:1, open:true, visible:true, permitted:true,
    today:'2026-12-16', renewals:subs.dueSoon, plans:[{target:500,saved:500}], limits:[{level:'warn',spent:86,monthly_limit:100}] });
  const close = () => {};
  return <div className={`movo-app glass-on theme-${theme} accent-green layout-${layout}`}>
    <main className="screen" />
    <BriefingSheet briefing={briefing} show name="Alex" controls={controls} onReview={(_,key)=>controls.complete(key)} onClose={close} onAsk={close}/>
  </div>;
}
createRoot(document.getElementById('root')).render(<Preview />);
