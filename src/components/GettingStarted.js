import React from 'react';
import Icon from './Icon';
import { t as tr } from '../lib/i18n';

/*
 * Get started checklist on Home (owner, 2026-12-07). Teaches by doing: each step opens the real form (or the guide),
 * and ticks itself off from the person's own records, so progress is derived on every render and never stored. Only
 * "explored the features" (guideExplored) and "hide the checklist" (gettingStartedHidden) are preferences.
 * It disappears once every step is done or the person hides it.
 */
export function gettingStartedSteps({ accounts = [], transactions = [], prefs = {} }) {
  const open = accounts.filter(a => !a.is_archived);
  return [
    { id: 'bank', icon: 'bank', title: 'Add a bank account', sub: 'Savings or checking, with its balance', done: open.some(a => a.account_type === 'bank') },
    { id: 'card', icon: 'card', title: 'Add a card', sub: 'Credit or debit, styled your way', done: open.some(a => a.account_type === 'card') },
    { id: 'log', icon: 'plus', title: 'Log a transaction', sub: 'An expense or income, in seconds', done: transactions.length > 0 },
    { id: 'explore', icon: 'grid', title: 'Explore features', sub: 'A quick tour of every tool', done: !!prefs.guideExplored },
  ];
}

export default function GettingStarted({ steps, onStep, onHide }) {
  const done = steps.filter(s => s.done).length;
  if (done === steps.length) return null;
  const ratio = done / steps.length;
  return <section className="card getting-started" aria-labelledby="getting-started-title">
    <header className="gs-head">
      <span className="gs-ring" style={{ '--p': ratio }} aria-hidden="true"><svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="15" /><circle cx="18" cy="18" r="15" pathLength="100" style={{ strokeDasharray: `${ratio * 100} 100` }} /></svg></span>
      <span className="gs-heading">
        <strong id="getting-started-title">{tr('Get started with MOVO')}</strong>
        <small>{tr('{done} of {total} done', { done, total: steps.length })}</small>
      </span>
      <button type="button" className="gs-hide" onClick={onHide} aria-label={tr('Hide checklist')}><Icon name="close" size={18} /></button>
    </header>
    <ol className="gs-steps">
      {steps.map(s => <li key={s.id} className={s.done ? 'is-done' : ''}>
        <button type="button" onClick={() => onStep(s.id)} disabled={s.done} aria-label={s.done ? `${tr(s.title)}, ${tr('Done')}` : undefined}>
          <span className="gs-icon" aria-hidden="true"><Icon name={s.done ? 'check' : s.icon} size={18} strokeWidth={s.done ? 2.6 : 2} /></span>
          <span className="gs-text"><strong>{tr(s.title)}</strong><small>{tr(s.sub)}</small></span>
          {!s.done && <Icon name="chevron" size={16} className="gs-go" />}
        </button>
      </li>)}
    </ol>
  </section>;
}
