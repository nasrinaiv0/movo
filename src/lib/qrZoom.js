/** Attach the native top-layer viewer without letting an underlying MOVO sheet handle Escape/Tab. */
export function attachQrDialog(dialog, trigger, dismiss, registerBack) {
  const closeButton = dialog.querySelector('button');
  const close = () => dismiss();
  const keydown = event => {
    if (event.key === 'Escape' || event.key === 'Tab') {
      event.preventDefault();
      event.stopPropagation();
      if (event.key === 'Escape') close();
      else closeButton?.focus();
    }
  };
  const cancel = event => { event.preventDefault(); event.stopPropagation(); close(); };
  const backdrop = event => { if (event.target === dialog) close(); };
  dialog.showModal();
  closeButton?.focus({ preventScroll: true });
  dialog.addEventListener('keydown', keydown);
  dialog.addEventListener('cancel', cancel);
  dialog.addEventListener('click', backdrop);
  const unregister = registerBack(close);
  return () => {
    unregister();
    dialog.removeEventListener('keydown', keydown);
    dialog.removeEventListener('cancel', cancel);
    dialog.removeEventListener('click', backdrop);
    if (dialog.open) dialog.close();
    if (trigger?.isConnected) trigger.focus({ preventScroll: true });
  };
}
