import React from 'react';
import { MovoMark } from './MovoLogo';
import { t as tr } from '../lib/i18n';
import { PLAN_LABELS } from '../lib/planAccess';

/*
 * A metallic MOVO badge identifies a verified paid plan. The free month's badge is white.
 */
const PLAN_STYLE = {
  pro: { tone: 'gold', label: PLAN_LABELS.pro, plan: PLAN_LABELS.pro },
  pro_plus: { tone: 'platinum', label: PLAN_LABELS.pro_plus, plan: PLAN_LABELS.pro_plus },
};

export function planBadge(plan, trial = false) {
  const style = PLAN_STYLE[plan];
  if (!style) return null;
  return trial && plan === 'pro' ? { ...style, tone: 'white', label: 'Free month' } : style;
}

export default function PlanBadge({ plan, trial = false, size = 26, label = false, className = '' }) {
  const badge = planBadge(plan, trial);
  if (!badge) return null;
  const trialNote = badge.tone === 'white' ? tr(badge.label) : '';
  const name = trialNote ? `${badge.plan} · ${trialNote}` : badge.plan;
  return <span className={`plan-badge${label ? ' with-label' : ''} ${className}`.trim()}>
    <span className={`plan-badge-mark tone-${badge.tone}`} style={{ '--plan-badge': `${size}px` }}
      role={label ? undefined : 'img'} aria-label={label ? undefined : name} aria-hidden={label ? true : undefined}>
      <MovoMark size={Math.round(size * 0.62)} tone={badge.tone} />
    </span>
    {label && <span className="plan-badge-text">{badge.plan}{trialNote && <small>{trialNote}</small>}</span>}
  </span>;
}
