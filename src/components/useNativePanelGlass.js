import { useEffect, useRef, useState } from 'react';
import { openSheetGlass, sheetGlassSupported } from '../lib/nativeSheetGlass';

/**
 * iOS app: Apple's Liquid Glass behind a centred dialog (owner, 2026-12-21: "make all sheets use the native iOS
 * glass effect"). The same capture → reveal → glass sequence as `Sheet` (lib/nativeSheetGlass.js): the dialog stays
 * hidden for a frame or two while the page is captured, opens with its normal surface, then UIKit draws the glass
 * panel under it. Closing, Reduce Transparency, the Liquid Glass setting off or any native refusal keep the opaque
 * surface. The web, Android and tests are unchanged.
 *
 * Returns `capturing`: render `data-glass-capture` on the dialog's layer while it is true.
 */
export default function useNativePanelGlass({ panelRef, backdropRef, closing = false }) {
  const [capturing, setCapturing] = useState(() => sheetGlassSupported());
  const glassRef = useRef(null);
  useEffect(() => {
    const glass = openSheetGlass({ sheet: panelRef.current, backdrop: backdropRef.current, reveal: () => setCapturing(false) });
    glassRef.current = glass;
    return () => { glassRef.current = null; glass.release(); };
  }, []); // mount-only: the nodes live as long as the dialog
  useEffect(() => { glassRef.current?.setSuspended(closing); }, [closing]);
  return capturing;
}
