import { useCallback, useEffect, useRef } from 'react';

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
      // GlassChrome's reported height already includes six points of clearance.
      const next = main ? Math.round(parseFloat(getComputedStyle(main).paddingTop) || 0) : 0;
      if (next === line) return;
      line = next;
      observer?.disconnect();
      observer = null;
      node.removeAttribute('data-under-header');
      if (!line) return;
      const current = new IntersectionObserver(entries => {
        if (observer !== current || !entries.length) return;
        const entry = entries[entries.length - 1];
        node.toggleAttribute('data-under-header', entry.intersectionRatio < 1 && entry.boundingClientRect.top < next);
      }, { rootMargin: `-${line}px 0px 0px 0px`, threshold: 1 });
      observer = current;
      observer.observe(node);
    };
    // The native bar arrives after the first paint and reports a new height with larger text or rotation.
    const changes = new MutationObserver(watch);
    changes.observe(root, { attributes: true, attributeFilter: ['class', 'style'] });
    watch();
    stop.current = () => { changes.disconnect(); observer?.disconnect(); observer = null; };
  }, []);
}
