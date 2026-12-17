import React, { useLayoutEffect, useRef } from 'react';
import Icon, { NasrinMark } from './Icon';
import { Sheet } from './ui';
import { t as tr } from '../lib/i18n';

// Keep the close button inside the focus trap, directly over the Plus. The
// dock can move with safe areas, display zoom and changes in orientation.
export default function QuickAddSheet({ onLog, onChat, onClose }) {
  const actions = useRef(null);
  useLayoutEffect(() => {
    const panel = actions.current.parentElement;
    const dock = document.querySelector('nav.bottom-nav');
    const plus = dock?.querySelector('.nav-center');
    if (!plus) return undefined;
    const align = () => {
      const box = plus.getBoundingClientRect();
      if (!box.width) return;
      const frame = panel.parentElement.getBoundingClientRect();
      panel.style.setProperty('--anchor-x', (box.left + box.width / 2 - frame.left) + 'px');
      panel.style.setProperty('--anchor-y', (frame.bottom - box.top - box.height / 2) + 'px');
      panel.style.setProperty('--dock-top', (frame.bottom - dock.getBoundingClientRect().top) + 'px');
    };
    align();
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(align) : null;
    observer?.observe(dock);
    window.addEventListener('resize', align);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', align);
    };
  }, []);

  const label = tr('Quick add');
  return <Sheet floating hideClose label={label} onClose={onClose} className="quick-add-sheet">
    {close => <>
      <div ref={actions} className="quick-add-options">
        <button type="button" className="quick-add-option" onClick={onLog}>
          <span className="quick-add-icon" aria-hidden="true"><Icon name="receiptAdd" size={24} filled /></span>
          <span className="quick-add-copy">
            <span className="quick-add-label">{tr('Log transaction')}</span>
            <span className="quick-add-sub">{tr('Income, expenses and transfers')}</span>
          </span>
        </button>
        <button type="button" className="quick-add-option" onClick={onChat}>
          <span className="quick-add-icon" aria-hidden="true"><NasrinMark size={27} /></span>
          <span className="quick-add-copy">
            <span className="quick-add-label">{tr('Chat')}</span>
            <span className="quick-add-sub">{tr('Ask NasrinAI')}</span>
          </span>
        </button>
      </div>
      <button type="button" className="quick-add-toggle" aria-label={tr('Close {name}', { name: label })} onClick={close}>
        <Icon name="plus" size={27} strokeWidth={2.2} />
        <NasrinMark size={32} />
      </button>
    </>}
  </Sheet>;
}
