import { useEffect, useRef } from 'react';
import { canAnimate, isInstant } from './motion';

/** Blocks rise in once when the screen opens. Refreshes, tab changes and Back show them at once. */
export function useMarketEntrance() {
  const entering = useRef(canAnimate() && !isInstant());
  useEffect(() => {
    const done = setTimeout(() => { entering.current = false; }, 700);
    return () => clearTimeout(done);
  }, []);
  return order => (entering.current ? { 'data-enter': order } : {});
}
