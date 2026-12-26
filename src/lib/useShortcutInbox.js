import { useEffect, useLayoutEffect, useRef } from 'react';
import { App as CapApp } from '@capacitor/app';
import { MovoNative } from './native';

// An event carries no data. Wait for setup, unlock and a free screen before
// asking for the single native request. Listening before reading also covers
// cold launches and requests made while MOVO is already in the foreground.
export default function useShortcutInbox({ enabled, epoch, ready, onRequest }) {
  const owner = useRef(null);
  const current = useRef(null);
  const seen = useRef(new Set());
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
          // New native inboxes issue a fresh UUID per request. Keep a small
          // process-local replay set, never the request text or a ledger ID.
          const id = request.requestID;
          if (id != null) {
            if (typeof id !== 'string' || !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(id)) return;
            const key = id.toLowerCase();
            if (seen.current.has(key)) return;
            seen.current.add(key);
            if (seen.current.size > 256) seen.current.delete(seen.current.values().next().value);
          }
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
