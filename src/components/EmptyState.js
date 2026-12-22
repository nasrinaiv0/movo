import React from 'react';
import AriesMascot from './AriesMascot';

/**
 * A screen with nothing to show yet (owner, 2026-12-21): Aries in a mood that fits, a title, one line and at most
 * one action, centred on a quiet card with the same slow background drift as the plan gate. `preview` replaces
 * Aries where a picture explains more (the sample card in Wallet). Strings arrive translated.
 */
export default function EmptyState({ mascot = 'waving', preview, title, body, children, className = '' }) {
  return <div className={`card empty-card empty-state-card ${className}`.trim()}>
    <span className="plan-gate-art" aria-hidden="true"><i /><i /><i /></span>
    {preview || <AriesMascot state={mascot} size={96} className="empty-state-aries" />}
    <h3>{title}</h3>
    {body && <p>{body}</p>}
    {children}
  </div>;
}
