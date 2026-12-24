import { nativePlatform } from './platform';

// UIKit's switch: 64×28 from iOS 26, 51×31 before.
const WIDE = { width: 64, height: 28 }, CLASSIC = { width: 51, height: 31 };
let size;

/** The size of the switch iOS draws itself (WebKit's `<input type="checkbox" switch>`, iOS 17.4 and later) in the
 *  iPhone app, or null where MOVO draws its own. WebKit's shape follows the iOS version, so one is measured once. */
export function systemSwitch() {
  if (nativePlatform() !== 'ios' || !('switch' in HTMLInputElement.prototype)) return null;
  if (!size) {
    const probe = document.createElement('input');
    probe.type = 'checkbox';
    probe.setAttribute('switch', '');
    probe.style.cssText = 'position:absolute;visibility:hidden';
    document.body.appendChild(probe);
    const box = probe.getBoundingClientRect();
    probe.remove();
    size = box.width > box.height * 2 ? WIDE : CLASSIC;
  }
  return size;
}
