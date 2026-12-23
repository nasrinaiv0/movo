import { MovoNative } from '../lib/native';
import { nativePlatform } from '../lib/platform';

export function startAndroidPower() {
  if (nativePlatform() !== 'android') return undefined;
  const root = document.documentElement;
  let live = true;
  let changed = false;
  const receive = settings => {
    if (live) root.classList.toggle('movo-low-power', settings?.lowPower === true);
  };
  const listener = MovoNative.addListener('powerMode', value => { changed = true; receive(value); });
  MovoNative.getPowerMode().then(value => { if (!changed) receive(value); }).catch(() => {});
  return () => {
    live = false;
    Promise.resolve(listener).then(handle => handle?.remove()).catch(() => {});
    root.classList.remove('movo-low-power');
  };
}
