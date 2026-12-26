import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { saveSplashSnapshot, splashSnapshot } from './loadingScreen';

// Match the three local CSS backgrounds. Never load a URL supplied by settings.
// Allow up to 600 ms for decoding, even if the artwork request stalls.
function artworkReady(start) {
  const image = new Image();
  const tall = window.matchMedia?.('(max-aspect-ratio: 1/2)').matches;
  const wide = window.matchMedia?.('(min-width: 768px) and (orientation: landscape)').matches;
  image.src = wide ? '/seasons/christmas-wide.webp' : tall ? '/movo-christmas-full-tall.webp' : '/movo-christmas-full.webp';
  return image.decode?.().then(() => Math.min(performance.now(), start + 600), () => start);
}

export function useLaunchSplash(config, today, decor, ready) {
  // Session readiness starts the fade. Sheets can safely snapshot the page
  // only once the launch artwork has actually left the WebView.
  const [visible, setVisible] = useState(() => !!document.getElementById('movo-splash'));
  const snapshot = useMemo(() => splashSnapshot(config, today, { decor }), [config, today, decor]);
  const frame = useRef(null);
  useEffect(() => { saveSplashSnapshot(snapshot); }, [snapshot]);
  useLayoutEffect(() => {
    const el = document.getElementById('movo-splash');
    if (!el || el.classList.contains('leaving')) return;
    el.dispatchEvent(new CustomEvent('movo:launch', { detail: snapshot }));
    const season = el.dataset.season;
    if (el.dataset.mode !== 'brand') frame.current = null;
    else if (frame.current?.season !== season || !frame.current) {
      // Measure from selection, so slow bundle downloads can't consume the hold.
      const start = performance.now();
      const decoded = season === 'christmas' ? artworkReady(start) : null;
      frame.current = { season, start, decoded };
    }
  }, [snapshot]);

  useEffect(() => {
    const el = document.getElementById('movo-splash');
    if (!ready || !el || el.classList.contains('leaving')) return undefined;
    let timer, cancelled = false;
    function fadeAt(end) {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        cancelled = true;
        el.classList.add('leaving');
        window.setTimeout(() => {
          el.remove();
          setVisible(false);
        }, 400);
      }, Math.max(0, end - performance.now()));
    }
    const current = frame.current;
    if (current?.decoded) {
      fadeAt(current.start + 1600);
      current.decoded.then(at => { if (!cancelled) fadeAt(at + 1000); });
    } else {
      fadeAt(current ? current.start + (current.season === 'christmas' ? 1000 : 450) : 0);
    }
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [ready, snapshot]);
  return visible;
}
