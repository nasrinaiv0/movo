import { useEffect, useLayoutEffect, useRef } from 'react';
import { App as CapApp } from '@capacitor/app';
import { MovoNative } from './native';

// An event carries no data. Wait for setup, unlock and a free screen before
// asking for the single native request. Listening before reading also covers
// cold launches and requests made while MOVO is already in the foreground.
export default function useShortcutInbox({ enabled, epoch, ready, onRequest }) {
  const owner = useRef(null);
  const current = useRef(null);
  useLayoutEffect(() => {
    if (!enabled) return undefined;
    if (owner.current === null) owner.current = epoch;
    current.current = ready ? onRequest : null;
    if (owner.current !== epoch) {
      owner.current = epoch;
      MovoNative.consumeShortcutRequest({ discard: true }).catch(() => {});
    }
    return () => { current.current = null; };
  }, [enabled, epoch, ready, onRequest]);

  useEffect(() => {
    if (!enabled || !ready) return undefined;
    let stopped = false;
    let reading = false;
    let again = false;
    const consume = async () => {
      if (stopped || document.hidden || !current.current || epoch !== owner.current) return;
      if (reading) { again = true; return; }
      reading = true;
      try {
        const { request } = await MovoNative.consumeShortcutRequest();
        if (request && !stopped && !document.hidden && owner.current === epoch && current.current) {
          reading = false;
          again = false;
          current.current(request);
          return;
        }
      } catch { /* Older app builds have no Shortcut inbox. */ }
      reading = false;
      if (again) { again = false; consume(); }
    };
    const handles = [MovoNative.addListener('shortcutReady', consume), CapApp.addListener('resume', consume)];
    document.addEventListener('visibilitychange', consume);
    Promise.all(handles).then(consume, consume);
    return () => {
      stopped = true;
      document.removeEventListener('visibilitychange', consume);
      handles.forEach(handle => handle.then(h => h?.remove()).catch(() => {}));
    };
  }, [enabled, epoch, ready]);
}
