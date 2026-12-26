import React from 'react';
import { MovoMark } from './MovoLogo';
import { t as tr } from '../lib/i18n';
import { BADGES, TIER_LABEL, nextBadge, badgeEarned, badgeByPlan } from '../lib/streak';
import { PLAN_LABELS } from '../lib/planAccess';

/** Days in a row and the badges they unlock. In Menu, and on Profile where the desktop sidebar stands in for Menu. */
export default function StreakCard({ streak, plan }) {
  const next = nextBadge(streak, plan);
  return <section className="card streak-card" aria-label={tr('Streak and badges')}>
    <div className="streak-head">
      <span><strong>{tr('{n}-day streak', { n: streak.count || 0 })}</strong><small>{next ? tr('{n} more day(s) to unlock {name}', { n: next.days - (streak.count || 0), name: tr(next.name) }) : tr('Every badge unlocked. Keep going!')}</small></span>
      <small className="streak-best">{tr('Best: {n}', { n: streak.best || 0 })}</small>
    </div>
    <ul className="streak-badges">
      {BADGES.map(b => { const earned = badgeEarned(b, streak, plan); const byPlan = badgeByPlan(b, plan) && (streak.best || 0) < b.days; const tier = TIER_LABEL[b.tier]; return <li key={b.id} title={tier ? `${tr(b.name)} · ${tier}` : tr(b.name)} className={`tier-${b.tier}`}>
        <span className={`streak-badge tier-${b.tier}${earned ? ' earned' : ''}`} style={{ '--badge': b.color }} aria-hidden="true"><MovoMark size={24} tone={earned ? 'white' : 'mono'} /></span>
        {tier && <i className="badge-tier" aria-hidden="true">{tier}</i>}
        <small className={byPlan ? 'streak-badge-plan' : undefined}>{byPlan ? PLAN_LABELS[plan] : tr('{n}d', { n: b.days })}</small>
        <span className="sr-only">{tr(b.name)}{tier ? ` (${tier})` : ''}: {earned ? tr('Earned') : tr('Locked')}</span>
      </li>; })}
    </ul>
    <p className="streak-note">{tr('A day counts when you open Movo. Badges stay earned even if a streak resets.')}</p>
  </section>;
}
