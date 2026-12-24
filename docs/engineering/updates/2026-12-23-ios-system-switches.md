# iPhone: on/off settings use the system's own switch

2026-12-23 · branch `feat/ios-widgets-siri-20261223` · owner request: "use the uikit of ios when toggling on/off buttons"

## What changes

- In the iPhone app every on/off switch is drawn, animated and coloured by iOS, on iOS 17.4 and later. This is WebKit's `<input type="checkbox" switch>`. It is not a `UISwitch` view: MOVO's pages are web pages, and a native view laid over them would drift while a sheet scrolls.
- Before iOS 17.4, on the web and on Android the switch stays MOVO's own drawing, unchanged.
- Four settings that were small checkboxes are now switches everywhere: personalized suggestions, letting people find a username, always syncing when back online, and splitting a bill payment. Agreements, confirmations and lists where several things can be ticked stay checkboxes.

## How it works

- `components/Toggle.js` is still the only switch. `lib/systemSwitch.js` decides which one to use and asks WebKit once for its shape, because iOS 26 has a wider one (64×28) than earlier versions (51×31).
- WebKit changes a switch whenever a finger lifts from it, even after scrolling. A 44 px label around the switch takes the touch instead, so scrolling scrolls. A sideways slide shows the new state and asks once, when the finger lifts.
- The switch stays controlled. A setting that needs a permission goes back when the permission is refused.

## Checks

- Unit tests: one tap, one slide in both directions, a slide back, a cancelled slide, scrolling, a disabled switch, a row label, a refused change, and the drawn switch on the web, Android and older iPhones.
- WebKitGTK 2.52.6 with its HTML switch turned on ran the real Settings page in English light, English dark and Arabic. A tap, a slide and the space key each changed the setting once. Dragging down did not change it.
- A browser standing in for the iPhone app measured the switches in Settings, Appearance and the Widget gallery, and the other rows with their real styles at 402 and 320 px, at the largest text and right to left. Each has a 64×44 px area inside its row.
- The iPhone test in `MOVOAcceptance.swift` presses one switch twice and keeps three pictures. Its first Mac run ([run 51592012708](https://github.com/nasrinaiv0/movo/actions/runs/51592012708)) stopped before any test: the helper `checkSystemSwitch` stood inside the part built only for iPhone Duo. It now stands outside it. The mistake was reproduced and the fix checked on Linux for both builds.

## Not proven yet

- How iOS 26 draws the switch inside MOVO, its animation and its tap feedback. Apple does not publish that drawing code. It needs the simulator run and then a real iPhone.
- The glass thumb that UIKit shows while a finger holds a switch may not appear in WebKit's version.

## Rollback

Revert this commit. No stored data, setting or native plugin changes.
