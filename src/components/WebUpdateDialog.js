import React, { useId, useLayoutEffect, useRef } from 'react';
import AriesMascot from './AriesMascot';
import { t as tr } from '../lib/i18n';
import { pushBackLayer } from '../lib/backNavigation';

export const OTHER_DIALOG = '[aria-modal="true"]:not(.web-update)';

const STATUS_MESSAGES = {
  work: 'Finish saving your work here before refreshing.',
  'other-tabs': 'Save your work and close other MOVO tabs, then try again.',
  retry: 'The update could not start. Try again.',
};

export default function WebUpdateDialog({ update, onDefer }) {
  const dialogRef = useRef(null);
  const titleId = useId();
  const refreshing = update.status === 'refreshing';
  const message = STATUS_MESSAGES[update.status];
  const dismiss = () => { if (!refreshing) onDefer(update.revision); };
  const dismissRef = useRef(dismiss);
  dismissRef.current = dismiss;

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    const app = dialog.closest('.movo-app');
    let releaseBack;
    const open = () => {
      if (app.querySelector(OTHER_DIALOG)) return;
      observer.disconnect();
      dialog.showModal();
      dialog.setAttribute('aria-modal', 'true');
      releaseBack = pushBackLayer(() => dismissRef.current());
    };
    // If an in-screen dialog is open, let it finish before showing the update.
    const observer = new MutationObserver(open);
    observer.observe(app, { childList: true, subtree: true });
    open();
    return () => {
      observer.disconnect();
      releaseBack?.();
      if (dialog.open) dialog.close();
      dialog.removeAttribute('aria-modal');
    };
  }, []);

  return <dialog ref={dialogRef} className="web-update" aria-labelledby={titleId} onCancel={event => { event.preventDefault(); dismiss(); }}>
    <AriesMascot pose="happy" size={84} animated={false} />
    <div className="web-update-copy">
      <h2 id={titleId}>{tr('A MOVO update is ready.')}</h2>
      <div role="status">{message && <p>{tr(message)}</p>}</div>
    </div>
    <div className="web-update-actions">
      <button type="button" className="web-update-defer" disabled={refreshing} onClick={dismiss}>{tr('Not now')}</button>
      <button type="button" className="primary-button" disabled={refreshing} onClick={update.refresh}>
        {refreshing ? tr('Refreshing…') : tr('Refresh MOVO')}
      </button>
    </div>
  </dialog>;
}
