import React, { useMemo, useState } from 'react';
import { t as tr } from '../lib/i18n';
import { dayKey } from '../lib/format';
import { candidatesFor, rankInsights } from '../lib/habitInsights';
import Toggle from './Toggle';
import './BriefingActions.css';

// These choices last for the active owner session. Nothing new is written
// to synced preferences, the ledger or the notification queue.
const defaults = { completed: [], dismissed: [], snoozed: {}, cadence: 'daily', enabled: true };

export function useBriefingActions({ owner, generation, today, permitted, visible, open, renewals, limits, plans }) {
  const [saved, setSaved] = useState(null);
  const options = useMemo(() => {
    if (saved?.owner !== owner || saved.generation !== generation) return defaults;
    if (saved.today !== today) return { ...saved.options, completed: [], dismissed: [] };
    return saved.options;
  }, [saved, owner, generation, today]);
  const change = patch => setSaved({ owner, generation, today, options: { ...options, ...patch } });
  const rows = useMemo(() => {
    if (!open || !permitted || !visible || !options.enabled) return [];
    const scope = { owner, generation, today };
    const candidates = candidatesFor(scope, { renewals, limits, plans });
    return rankInsights({ ...scope, ...options, permitted, visible }, candidates);
  }, [owner, generation, today, permitted, visible, open, renewals, limits, plans, options]);

  return {
    rows, options, change,
    complete: key => change({ completed: [...options.completed, key] }),
    dismiss: key => change({ dismissed: [...options.dismissed, key] }),
    snooze: key => {
      const tomorrow = new Date(today + 'T12:00:00');
      tomorrow.setDate(tomorrow.getDate() + 1);
      change({ snoozed: { ...options.snoozed, [key]: dayKey(tomorrow) } });
    },
    reset: () => setSaved(null),
  };
}

export default function BriefingActions({ controls, onReview }) {
  const { rows, options, change, dismiss, snooze, reset } = controls;
  function hide(event, changeRow, key) {
    const row = event.currentTarget.closest('section');
    const sibling = row.nextElementSibling;
    const next = sibling?.tagName === 'SECTION'
      ? sibling.querySelector('button') : sibling?.firstElementChild;
    changeRow(key);
    next?.focus({ preventScroll: true });
  }
  return <div className="brief-actions">
    {rows.map(row => <section key={row.id}>
      <p>{tr(row.explanation)}</p>
      <div>
        <button type="button" onClick={() => onReview(row.action, row.dedupeKey)}>
          {row.action === 'Subscriptions' ? tr('Subscriptions') : row.action === 'plans' ? tr('Plans') : tr('Spending limits')}
        </button>
        <button type="button" onClick={event => hide(event, snooze, row.dedupeKey)}>{tr('Snooze until tomorrow')}</button>
        <button type="button" onClick={event => hide(event, dismiss, row.dedupeKey)}>{tr('Dismiss')}</button>
      </div>
    </section>)}
    <details>
      <summary>{tr('Briefing options for this session')}</summary>
      <label className="setting-switch"><span>{tr('Personalized suggestions')}</span>
        <Toggle label={tr('Personalized suggestions')} checked={options.enabled} onChange={enabled => change({ enabled })} /></label>
      <label>{tr('Open automatically')}
        <select value={options.cadence} onChange={e => change({ cadence:e.target.value })}>
          <option value="daily">{tr('Daily')}</option>
          <option value="weekly">{tr('Mondays')}</option>
          <option value="off">{tr('Off')}</option>
        </select>
      </label>
      <button type="button" onClick={reset}>{tr('Reset suggestions')}</button>
    </details>
  </div>;
}
