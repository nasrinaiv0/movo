import React, { useLayoutEffect, useRef } from 'react';
import Icon, { NasrinMark } from './Icon';
import { MovoMark } from './MovoLogo';
import { Sheet } from './ui';
import { t as tr } from '../lib/i18n';

// Keep the close button inside the focus trap, directly over the Plus. The
// dock can move with safe areas, display zoom and changes in orientation.
export default function QuickAddSheet({ onLog, onChat, onClose }) {
  const actions = useRef(null);
  useLayoutEffect(() => {
    const panel = actions.current.parentElement;
    const dock = document.querySelector('nav.bottom-nav, .side-buttons nav.side-nav');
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
    window.visualViewport?.addEventListener('resize', align);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', align);
      window.visualViewport?.removeEventListener('resize', align);
    };
  }, []);

  const label = tr('Quick add');
  return <Sheet floating hideClose label={label} onClose={onClose} className="quick-add-sheet">
    {close => <>
      <div ref={actions} className="quick-add-options">
        <button type="button" className="quick-add-option" aria-description={tr('Income, expenses and transfers')} onClick={onLog}>
          <span className="quick-add-glass" aria-hidden="true" />
          <span className="quick-add-icon" aria-hidden="true"><MovoMark tone="white" size={18} /><span className="quick-add-plus"><Icon name="plus" size={10} strokeWidth={3} /></span></span>
          <span className="quick-add-label">{tr('Log')}</span>
        </button>
        <button type="button" className="quick-add-option" aria-description={tr('Chat')} onClick={onChat}>
          <span className="quick-add-glass" aria-hidden="true" />
          <span className="quick-add-icon" aria-hidden="true"><NasrinMark size={20} /></span>
          <span className="quick-add-label">NasrinAI</span>
        </button>
      </div>
      <button type="button" className="quick-add-toggle" aria-label={tr('Close {name}', { name: label })} onClick={close}>
        <Icon name="plus" size={27} strokeWidth={2.2} />
        <NasrinMark size={32} />
      </button>
    </>}
  </Sheet>;
}
