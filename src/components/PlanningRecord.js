import React from 'react';
import Icon from './Icon';
import { t as tr } from '../lib/i18n';

/* One loan, debt or amount owed to you. The single main action (Pay or Collect) and the record's other controls share
   one row; a closed record keeps its controls but has nothing left to pay or collect. */
export default function PlanningRecord({ icon, tone, name, detail, extra, progress, progressLabel, amount, status, onOpen, action, onAction, onReceipts, onEdit, onDelete, busy }) {
  const summary = <>
    <span className={`stat-icon tone-${tone}`}><Icon name={icon} size={17} strokeWidth={2} /></span>
    <span className="fp-main"><strong>{name}</strong><small>{detail}</small>{extra}
      {action && progress !== null && <span className="progress-track" aria-label={progressLabel}><span style={{ width: `${progress}%` }} /></span>}</span>
    <span className="fp-amount"><b>{amount}</b>{status}</span>
  </>;
  return <article className="card fp-loan-card">
    {onOpen ? <button type="button" className="fp-row" disabled={busy} onClick={onOpen}>{summary}</button> : <div className="fp-row">{summary}</div>}
    <div className="fp-record-foot">
      {onReceipts && <button type="button" className="secondary-button owed-history" disabled={busy} onClick={onReceipts}><Icon name="receipt" size={16} />{tr('Receipts')}</button>}
      <div className="fp-loan-actions" role="group" aria-label={tr('Actions for {name}', { name })}>
        {action && <button type="button" className="primary-button" disabled={busy} onClick={onAction}><Icon name="wallet" size={16} />{action}</button>}
        <button type="button" className="secondary-button fp-icon-action" disabled={busy} onClick={onEdit}><Icon name="edit" size={18} /><span className="sr-only">{tr('Edit')}</span></button>
        <button type="button" className="secondary-button fp-icon-action" disabled={busy} onClick={onDelete}><Icon name="trash" size={18} /><span className="sr-only">{tr('Delete')}</span></button>
      </div>
    </div>
  </article>;
}

/* Paid off, collected and written off records, folded away unless they are all there is. */
export function ClosedRecords({ items, open, render }) {
  if (!items.length) return null;
  return <details className="fp-closed" open={open}>
    <summary><span>{tr('Closed')}</span><b>{items.length}</b><Icon name="chevron" size={15} /></summary>
    <div className="fp-loan-list">{items.map(render)}</div>
  </details>;
}
