import { useEffect } from 'react';
import { SystemBarType, SystemBars, SystemBarsStyle } from '@capacitor/core';
import { nativePlatform } from './platform';

/*
 * Android status and navigation bar icons (app audit, 2026-12-21).
 * Android colours them for the phone's own theme, so MOVO in Dark on a light phone had dark icons on a dark page.
 * Only a page drawn behind the bars decides their contrast. Android 14 and older, and older WebViews, keep opaque
 * bars in the phone's colours: `env()` reports no inset there and the icons are left alone. The plugin's injected
 * `--safe-area-inset-top` cannot tell these cases apart. iOS follows the window's interface style instead.
 */
const PICTURE_HEADER = 'main :is(.home-hero, .home-hero-block)';
const COVERS_HEADER = '.search-overlay, .quick-add-sheet, .lock-screen, .movo-film'; // full screen, in MOVO's theme
const LATE_INSETS_MS = 1200;

let applied = '';
let opaque = false; // measured once per window size: the probe forces a style read

function drawsBehindStatusBar() {
  const probe = document.createElement('i');
  probe.style.cssText = 'position:fixed;visibility:hidden;padding-top:env(safe-area-inset-top, 0px)';
  document.body.appendChild(probe);
  const inset = parseFloat(getComputedStyle(probe).paddingTop) || 0;
  probe.remove();
  return inset > 0;
}

/** The picture Home header has white text in both themes, so its status icons are light too. */
export function barStyles(dark, doc = document) {
  const picture = !!doc.querySelector(PICTURE_HEADER) && !doc.querySelector(COVERS_HEADER);
  const style = isDark => isDark ? SystemBarsStyle.Dark : SystemBarsStyle.Light; // "Dark" means light icons
  return { status: style(dark || picture), navigation: style(dark) };
}

export function syncSystemBars(dark, { behind = drawsBehindStatusBar, remeasure = false } = {}) {
  if (nativePlatform() !== 'android') return;
  if (remeasure) opaque = false;
  const { status, navigation } = barStyles(dark);
  const key = `${status}|${navigation}`;
  if (key === applied || opaque) return;
  if (!behind()) { opaque = true; return; }
  applied = key;
  Promise.all([
    SystemBars.setStyle({ style: status, bar: SystemBarType.StatusBar }),
    SystemBars.setStyle({ style: navigation, bar: SystemBarType.NavigationBar }),
  ]).catch(() => { if (applied === key) applied = ''; }); // cosmetic: the next render tries again
}

export function useSystemBars(dark) {
  // Runs after every App render: the Home header, search and Quick add change the answer without a theme change.
  useEffect(() => { syncSystemBars(dark); });
  // The first insets can arrive after the first render.
  useEffect(() => {
    if (nativePlatform() !== 'android') return undefined;
    const sync = () => syncSystemBars(dark, { remeasure: true });
    const late = setTimeout(sync, LATE_INSETS_MS);
    window.addEventListener('resize', sync);
    return () => { clearTimeout(late); window.removeEventListener('resize', sync); };
  }, [dark]);
}
