import React, { useEffect, useState } from 'react';
import { DASHBOARD_CARDS, DASHBOARD_LANDINGS, DEFAULTS, REFRESH_MINUTES } from '../lib/appConfigRules';

/*
 * Owner console → Settings (2026-12-04): which Overview cards appear and in what order, the page the console opens
 * on, and automatic refresh. Stored in public.movo_app_config under the owner-only key `owner_dashboard` (never
 * readable by the app), shared by every allowlisted owner.
 */
export const CARD_NAMES = {
  kpis: ['Key figures', 'Users, plans, trials and activity counts'],
  activity: ['Daily activity', 'Sign-ups, active people and records over 30 days'],
  plans: ['Plan mix', 'Free, Pro and Pro+ with free-month trials'],
  signups: ['Weekly sign-ups', 'The last 12 weeks'],
  channels: ['Capture channels', 'How records are added'],
  stores: ['Downloads & reviews', 'Latest figures you entered from each store'],
};
const LANDING_NAMES = { overview: 'Overview', analytics: 'Analytics', users: 'Users', stores: 'Downloads & reviews', experience: 'App experience', support: 'Support Center' };

export default function OwnerSettings({ setting, request, onSaved }) {
  const [draft, setDraft] = useState(setting?.value || DEFAULTS.owner_dashboard);
  const [version, setVersion] = useState(setting?.updatedAt || null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  useEffect(() => { setDraft(setting?.value || DEFAULTS.owner_dashboard); setVersion(setting?.updatedAt || null); }, [setting]);
  const hidden = DASHBOARD_CARDS.filter(id => !draft.cards.includes(id));
  const move = (id, step) => {
    const cards = [...draft.cards];
    const i = cards.indexOf(id), j = i + step;
    if (i < 0 || j < 0 || j >= cards.length) return;
    [cards[i], cards[j]] = [cards[j], cards[i]];
    setDraft({ ...draft, cards });
  };
  const toggle = (id, on) => setDraft({ ...draft, cards: on ? [...draft.cards, id] : draft.cards.filter(x => x !== id) });
  const dirty = JSON.stringify(draft) !== JSON.stringify(setting?.value || DEFAULTS.owner_dashboard);
  const save = async () => {
    setBusy(true); setStatus('');
    try {
      const result = await request({ action: 'config_set', key: 'owner_dashboard', value: draft, expectedUpdatedAt: version });
      setVersion(result.updatedAt); setStatus('Console settings saved.'); onSaved?.(result.value);
    } catch (e) {
      setStatus(e.status === 409 ? 'Another owner changed these settings. Reload and try again.' : 'Not saved. Try again.');
    } finally { setBusy(false); }
  };
  return <section className="occ-card occ-studio-card">
    <div className="occ-heading"><div><h3>Console layout</h3><p>Choose the Overview cards, their order, where the console opens and how often it refreshes. Applies to every owner.</p></div><span className="occ-tag">Owner only</span></div>
    <h4 className="occ-subhead">Overview cards</h4>
    <ol className="occ-card-order">
      {draft.cards.map((id, i) => <li key={id}>
        <label className="occ-check"><input type="checkbox" checked onChange={() => toggle(id, false)} /><span><strong>{CARD_NAMES[id][0]}</strong><small>{CARD_NAMES[id][1]}</small></span></label>
        <div className="occ-order-buttons">
          <button type="button" className="occ-icon-button" aria-label={`Move ${CARD_NAMES[id][0]} up`} disabled={i === 0} onClick={() => move(id, -1)}>↑</button>
          <button type="button" className="occ-icon-button" aria-label={`Move ${CARD_NAMES[id][0]} down`} disabled={i === draft.cards.length - 1} onClick={() => move(id, 1)}>↓</button>
        </div>
      </li>)}
      {hidden.map(id => <li key={id} className="off">
        <label className="occ-check"><input type="checkbox" checked={false} onChange={() => toggle(id, true)} /><span><strong>{CARD_NAMES[id][0]}</strong><small>Hidden · {CARD_NAMES[id][1]}</small></span></label>
      </li>)}
    </ol>
    <div className="occ-grant-fields">
      <label>Open the console on<select value={draft.landing} onChange={e => setDraft({ ...draft, landing: e.target.value })}>{DASHBOARD_LANDINGS.map(id => <option key={id} value={id}>{LANDING_NAMES[id]}</option>)}</select></label>
      <label>Refresh data automatically<select value={draft.refreshMinutes} onChange={e => setDraft({ ...draft, refreshMinutes: Number(e.target.value) })}>{REFRESH_MINUTES.map(n => <option key={n} value={n}>{n ? `Every ${n} minute${n > 1 ? 's' : ''}` : 'Off (refresh by hand)'}</option>)}</select></label>
    </div>
    <div className="occ-save-bar"><span role="status" aria-live="polite">{status}</span>
      <div><button type="button" className="occ-secondary" disabled={!dirty || busy} onClick={() => setDraft(setting?.value || DEFAULTS.owner_dashboard)}>Discard</button>
        <button type="button" className="occ-primary" disabled={!dirty || busy} onClick={save}>{busy ? 'Saving…' : 'Save settings'}</button></div></div>
  </section>;
}
