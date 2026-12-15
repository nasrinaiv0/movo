import React from 'react';
import Icon from './Icon';
import { Sheet } from './ui';
import { t as tr } from '../lib/i18n';

/**
 * The dock's centre Plus (owner, 2026-12-14): one tap to log a transaction, or to open NasrinAI chat.
 * Logging comes first because it is the faster, more frequent action.
 */
export default function QuickAddSheet({ onLog, onChat, onClose }) {
  return <Sheet title={tr('Quick add')} onClose={onClose} className="quick-add-sheet">
    <div className="quick-add-options">
      <button type="button" className="quick-add-option" onClick={onLog}>
        <span className="quick-add-icon" aria-hidden="true"><Icon name="receiptAdd" size={23} filled /></span>
        <span className="quick-add-copy">
          <span className="quick-add-label">{tr('Log transaction')}</span>
          <span className="quick-add-sub">{tr('Income, expenses and transfers')}</span>
        </span>
        <Icon name="chevron" size={16} />
      </button>
      <button type="button" className="quick-add-option" onClick={onChat}>
        <span className="quick-add-icon" aria-hidden="true"><Icon name="chat" size={23} filled /></span>
        <span className="quick-add-copy">
          <span className="quick-add-label">{tr('Chat')}</span>
          <span className="quick-add-sub">{tr('Ask NasrinAI')}</span>
        </span>
        <Icon name="chevron" size={16} />
      </button>
    </div>
  </Sheet>;
}
