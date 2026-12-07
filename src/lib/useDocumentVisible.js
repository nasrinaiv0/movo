import { useEffect, useState } from 'react';

const isVisible = () => typeof document === 'undefined' || document.visibilityState !== 'hidden';

/** Whether the page is visible, so decorative motion can pause in the background instead of running unseen. */
export function useDocumentVisible() {
  const [visible, setVisible] = useState(isVisible);
  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    const update = () => setVisible(isVisible());
    document.addEventListener('visibilitychange', update);
    return () => document.removeEventListener('visibilitychange', update);
  }, []);
  return visible;
}
