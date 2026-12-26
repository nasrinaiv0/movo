import { useLayoutEffect, useRef } from 'react';
import { canAnimate } from './motion';

/*
 * Toggle squash (owner, 2026-12-24): the knob of MOVO's own switch gets wider and flatter on its way across and is
 * exactly round-ended again when it arrives, without overshoot. It plays once when the setting really changes, so a
 * page full of switches opens still and a refused change does nothing. The iPhone app shows iOS's own switch instead.
 */
export const SQUASH_MS = 340; // the knob's travel in Toggle.css
export const SQUASH = [
  { scale: '1 1', easing: 'ease-out' },
  { scale: '1.2 .86', offset: 0.3, easing: 'cubic-bezier(.3,0,.3,1)' },
  { scale: '1 1' },
];

/** Ref for the switch's track, whose `::after` is the knob. */
export function useToggleSquash(checked) {
  const track = useRef(null);
  const last = useRef(checked);
  useLayoutEffect(() => {
    if (last.current === checked) return undefined;
    last.current = checked;
    const node = track.current;
    // Without the separate `translate` property the knob's travel would be scaled too.
    if (!canAnimate() || typeof node?.animate !== 'function' || !window.CSS?.supports?.('translate', '1px')) return undefined;
    const squash = node.animate(SQUASH, { duration: SQUASH_MS, pseudoElement: '::after' });
    return () => squash.cancel();
  }, [checked]);
  return track;
}
