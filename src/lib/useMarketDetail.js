import { useEffect, useLayoutEffect, useRef } from 'react';
import { pushBackLayer } from './backNavigation';

const scroller = () => (typeof document === 'undefined' ? null : document.scrollingElement);

/**
 * One asset opened inside a market screen. It starts at the top, Back returns to the list before leaving the screen,
 * and the list comes back where the person left it. Call `remember()` as the asset opens.
 */
export function useMarketDetail(id, close) {
  const closeRef = useRef(close);
  closeRef.current = close;
  const listTop = useRef(null);
  useEffect(() => (id ? pushBackLayer(() => closeRef.current()) : undefined), [id]);
  useLayoutEffect(() => {
    const page = scroller();
    if (!page) return;
    if (id) page.scrollTop = 0;
    else if (listTop.current !== null) { page.scrollTop = listTop.current; listTop.current = null; }
  }, [id]);
  return () => { if (listTop.current === null) listTop.current = scroller()?.scrollTop ?? 0; };
}
