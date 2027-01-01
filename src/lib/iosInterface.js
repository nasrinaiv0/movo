import { Capacitor } from '@capacitor/core';
import { MovoNative } from './native';
import { enableFontScaling } from './fontPrefs';
import { startControlGlass } from './nativeControlGlass';

const generations = new WeakMap();
/** Physical sides: Apple keeps a vertical bar on the same side of the device in right-to-left languages. */
export const BAR_PLACEMENTS = ['left', 'right', 'bottom'];

/** Device accessibility settings are ephemeral; never save them into an account's preferences. */
export function applyIosInterface(settings, root = document.documentElement) {
  generations.set(root, (generations.get(root) || 0) + 1);
  root.classList.toggle('ios-right-rail', settings?.supportsRightRail === true);
  root.classList.toggle('ios-vertical-bars', settings?.verticalBars === true);
  // Only an iPhone Duo host sends this. Every other device keeps the rules in lib/layout.js.
  const bars = settings?.windowBars;
  const inset = Number(bars?.inset);
  if (BAR_PLACEMENTS.includes(bars?.placement) && Number.isFinite(inset) && inset >= 0 && inset <= 240) {
    root.style.setProperty('--ios-bar-inset', inset + 'px');
    root.dataset.iosBars = bars.placement;
    // Where a side bar may start: below the camera on a closed phone.
    const top = Number(bars.top);
    root.style.setProperty('--ios-bar-top', (Number.isFinite(top) && top > 0 && top <= 600 ? top : 0) + 'px');
  } else {
    delete root.dataset.iosBars;
    root.style.removeProperty('--ios-bar-inset');
    root.style.removeProperty('--ios-bar-top');
  }
  const geometry = settings?.windowLayout;
  if (geometry?.folds?.length) {
    const value = JSON.stringify(geometry);
    if (root.dataset.iosWindow !== value) root.dataset.iosWindow = value;
  } else {
    delete root.dataset.iosWindow;
  }
  root.classList.toggle('ios-system-appearance', settings?.supportsSystemAppearance === true);
  root.classList.toggle('ios-control-glass', settings?.supportsControlGlass === true);
  root.classList.toggle('ios-native-controls', settings?.supportsNativeControls === true);
  for (const [key, name] of Object.entries({ panel: '--ios-panel-bg', field: '--ios-field-bg', separator: '--ios-separator' })) {
    const color = settings?.colors?.[key];
    if (typeof color === 'string' && /^rgba\(\d{1,3}, \d{1,3}, \d{1,3}, (?:0(?:\.\d+)?|1(?:\.0+)?)\)$/.test(color)) root.style.setProperty(name, color);
  }
  const scale = Number(settings?.textScale);
  if (Number.isFinite(scale) && scale >= 0.5 && scale <= 4) root.style.setProperty('--ios-text-scale', String(scale));
  const buttonHeight = settings?.buttonHeight;
  if (Number.isFinite(buttonHeight) && buttonHeight >= 44 && buttonHeight <= 72) {
    root.style.setProperty('--ios-button-height', buttonHeight + 'px');
  }
  const height = Number(settings?.topBarHeight);
  if (Number.isFinite(height) && height >= 44 && height <= 240) root.style.setProperty('--native-top-height', height + 'px');
  const rail = Number(settings?.railWidth);
  if (Number.isFinite(rail) && rail >= 0 && rail <= 240) root.style.setProperty('--native-rail-width', rail + 'px');
  for (const [key, name] of Object.entries({ lowPower: 'movo-low-power', reduceMotion: 'ios-reduce-motion', reduceTransparency: 'ios-reduce-transparency', boldText: 'ios-bold-text', increaseContrast: 'ios-increase-contrast' })) {
    root.classList.toggle(name, settings?.[key] === true);
  }
}

/** Keep the hybrid content in step with UIKit, with web fallbacks for older installed binaries. */
export function startIosInterface() {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'ios') return () => {};
  const root = document.documentElement;
  root.classList.add('ios-interface');
  const stopGlass = startControlGlass(MovoNative);
  enableFontScaling();
  let stopped = false;
  const requested = generations.get(root) || 0;
  const receive = settings => { if (!stopped) applyIosInterface(settings, root); };
  const listener = MovoNative.addListener('interfacePreferencesChanged', receive);
  MovoNative.getInterfacePreferences().then(settings => {
    if (!stopped && (generations.get(root) || 0) === requested) receive(settings);
  }).catch(() => {}); // Older binaries retain media-query and app text-size behavior.
  const viewport = window.visualViewport;
  const resize = () => {
    if (stopped || !viewport) return;
    if (Number.isFinite(viewport.height) && viewport.height > 0) root.style.setProperty('--ios-viewport-height', viewport.height + 'px');
    if (Number.isFinite(viewport.offsetTop) && viewport.offsetTop >= 0) root.style.setProperty('--ios-viewport-top', viewport.offsetTop + 'px');
  };
  viewport?.addEventListener('resize', resize);
  viewport?.addEventListener('scroll', resize);
  resize();
  return () => {
    stopped = true;
    stopGlass();
    root.classList.remove('ios-control-glass', 'ios-native-controls');
    Promise.resolve(listener).then(handle => handle?.remove()).catch(() => {});
    viewport?.removeEventListener('resize', resize);
    viewport?.removeEventListener('scroll', resize);
    delete root.dataset.iosWindow;
    delete root.dataset.iosBars;
    root.classList.remove('movo-low-power', 'ios-interface', 'ios-right-rail', 'ios-vertical-bars', 'ios-system-appearance', 'ios-reduce-motion', 'ios-reduce-transparency', 'ios-bold-text', 'ios-increase-contrast');
    for (const name of ['--ios-button-height', '--ios-panel-bg', '--ios-field-bg', '--ios-separator', '--ios-text-scale', '--native-top-height', '--native-rail-width', '--ios-bar-inset', '--ios-bar-top', '--ios-viewport-height', '--ios-viewport-top']) root.style.removeProperty(name);
  };
}
