import React from 'react';
import AriesMascot from './AriesMascot';
import PlanBadge from './PlanBadge';
import { t as tr } from '../lib/i18n';

/**
 * A feature the current plan does not include: Aries, the plan it needs, what it unlocks and one way forward,
 * centred between the header and the dock. Decorative shapes drift behind it (CSS only, off with reduced motion).
 */
export default function PlanGate({ plan, planId, title, body, action, onAction, mascot = 'reminder' }) {
  return <section className="plan-gate" aria-labelledby="plan-gate-title">
    <span className="plan-gate-art" aria-hidden="true"><i /><i /><i /></span>
    <AriesMascot state={mascot} size={120} className="plan-gate-aries" />
    {planId ? <span className="plan-gate-pill has-badge"><PlanBadge plan={planId} size={20} label /></span> : plan && <span className="plan-gate-pill">{tr(plan)}</span>}
    <h2 id="plan-gate-title">{tr(title)}</h2>
    {body && <p>{tr(body)}</p>}
    {action && onAction && <button type="button" className="primary-button plan-gate-action" onClick={onAction}>{tr(action)}</button>}
  </section>;
}
