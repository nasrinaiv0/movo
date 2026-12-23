import { useCallback, useEffect, useRef } from 'react';

const CLEARANCE = 14; // px below the bar where the control starts to fade, so it is gone before the buttons cover it

/**
 * Marks a control with data-under-header while it passes behind the iPhone app's native header.
 * The page's top padding is exactly that header's height, safe area included. Returns a ref callback.
 */
export function useUnderHeader() {
  const stop = useRef(null);
  useEffect(() => () => stop.current?.(), []);
  return useCallback((node) => {
    stop.current?.();
    stop.current = null;
    if (!node || typeof IntersectionObserver === 'undefined') return;
    const root = document.documentElement;
    let observer = null, line = -1;
    const watch = () => {
      const main = root.classList.contains('native-chrome') ? node.closest('main') : null;
      const next = main ? Math.round(parseFloat(getComputedStyle(main).paddingTop) || 0) + CLEARANCE : 0;
      if (next === line) return;
      line = next;
      observer?.disconnect();
      node.removeAttribute('data-under-header');
      if (!line) return;
      observer = new IntersectionObserver(([entry]) => {
        node.toggleAttribute('data-under-header', entry.intersectionRatio < 1 && entry.boundingClientRect.top < line);
      }, { rootMargin: `-${line}px 0px 0px 0px`, threshold: 1 });
      observer.observe(node);
    };
    // The native bar arrives after the first paint and reports a new height with larger text or rotation.
    const changes = new MutationObserver(watch);
    changes.observe(root, { attributes: true, attributeFilter: ['class', 'style'] });
    watch();
    stop.current = () => { changes.disconnect(); observer?.disconnect(); };
  }, []);
}
