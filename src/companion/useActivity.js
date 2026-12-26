import { useEffect, useState } from 'react';
import { renderMode } from './policy';

// Keep one observer per visible stage. No active timer or frame loop when suspended.
export default function useActivity(host, paused, suspended = false) {
  const [mode, setMode] = useState('suspended');
  useEffect(() => {
    const node = host.current;
    if (!node) return undefined;
    const media = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    const root = document.documentElement;
    const connection = navigator.connection;
    let visible = typeof IntersectionObserver === 'undefined';
    let foreground = true;
    const update = () => setMode(renderMode({
      visible, foreground: foreground && !document.hidden, paused, suspended,
      reduced: !!media?.matches || root.classList.contains('ios-reduce-motion'),
      lowPower: root.classList.contains('movo-low-power'), saveData: !!connection?.saveData,
    }));
    const hide = () => { foreground = false; update(); };
    const show = () => { foreground = true; update(); };
    const view = visible ? null : new IntersectionObserver(entries => {
      visible = entries[entries.length - 1]?.isIntersecting === true;
      update();
    });
    const settings = new MutationObserver(update);
    settings.observe(root, { attributes: true, attributeFilter: ['class'] });
    view?.observe(node);
    media?.addEventListener?.('change', update);
    connection?.addEventListener?.('change', update);
    document.addEventListener('visibilitychange', update);
    window.addEventListener('pagehide', hide);
    window.addEventListener('pageshow', show);
    update();
    return () => {
      settings.disconnect();
      view?.disconnect();
      media?.removeEventListener?.('change', update);
      connection?.removeEventListener?.('change', update);
      document.removeEventListener('visibilitychange', update);
      window.removeEventListener('pagehide', hide);
      window.removeEventListener('pageshow', show);
    };
  }, [host, paused, suspended]);
  return suspended ? 'suspended' : paused ? 'still' : mode;
}
