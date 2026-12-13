# Frosted navigation, Duo layout and Shortcuts review links

Codex · 13 December 2026 · draft [#421](https://github.com/nasrinaiv0/movo/pull/421) · follows [the adaptive redesign](2026-12-12-adaptive-movo.md) at 4c10d627.

## Navigation

The owner marked readable content below the floating dock. The old bottom fade hid itself over scenery and chat. Android and web now sample the scrolling page across the full width, including the bottom safe area. An opacity ramp hides detail on engines that cannot composite backdrop blur. The noninteractive layer sits below the controls. The selected pill gets a local SVG refraction map when extra glass effects are on. No external image, script, screen capture or continuous drawing is needed. The dock, side navigation and composer use MOVO colors and honor the solid and increased-contrast settings.

The native iOS dock uses a separate UIKit material from the dock edge to the physical bottom. It stays below the web composer, clears on dialogs and disappears on a right rail. The right rail keeps the full-width canvas. UIKit reports active display divisions to the pane layout on compatible SDKs. A transient bridge failure leaves web controls available and permits three recovery attempts. The strict simulator run uses the Xcode 27 runner and requires an iPhone Duo runtime of at least 27.1. It checks that the window fills the expanded screen before testing control bounds.

## Independent review and corrections

Review caught clipped Money Flow labels, the wallet action overlapping long balances, a sign-in prompt colliding with the composer under a short keyboard viewport, overlapping chat hit areas, an opaque chat background, and payment alerts competing with native controls. Compact chat now preserves the sign-in action and hides its explanation while typing. Native blur ends at the composer boundary. Review links now omit device keys so they always require confirmation. Existing keyed links still parse. The private Authorization value remains a separate registered-device action.

## Verification

- The regression checks reproduced the missing frost and opaque bar, the narrow keyboard layout, the credential in the review URL and a bridge recovery failure before correction.
- The local production build ran 14 Node checks, translation validation, TypeScript, 2,145 Jest tests in 312 suites and offline packaging. Two iOS distribution checks, the source contract and 45 Python checks passed. The Python tests exercise the workflow and simulator selection with controlled fixtures.
- The production server passed 37 browser checks each in English and Arabic at largest text. Nine Chromium and eight WebKit glass scenarios covered scenery, tablet navigation, extra effects, Android CSS, and disabled glass. Chromium also exercised reduced transparency. Scroll a fictional Home account behind the bar with dark pink accents and repeat with light scenery. Check that only the backdrop blurs and controls remain tappable. Confirm the composer stays clear at 165 and 310 CSS pixels of usable height.
- The local Chromium and WebKit comparison used the same Home scroll offset with and without the frost layer. Across a four-pixel strip below the dock, luminance deviation fell from 32.7 to 1.5 in Chromium and from 32.2 to 2.0 in WebKit. These measurements are from browser rendering with synthetic records.
- Prior hosted [iOS](https://github.com/nasrinaiv0/movo/actions/runs/49030124877) and [Duo](https://github.com/nasrinaiv0/movo/actions/runs/49030167321) runs respectively stopped during guest navigation and on a runner without the required SDK. Check fresh hosted runs on this revision. Local browser simulations do not certify a simulator or physical hardware.

No new dependencies, migrations, production settings, purchases or signing changes. Reverting this change restores the previous controls, simulator orchestration and link generator.

## Clarity follow-up · 120% refraction

Codex continued from 9d7a3bf1 after the owner requested a clearer lens and 120% refraction. The first implementation stacked tint and blur over the dock and applied a small map only to the selected pill. The revised capsule follows the supplied Clarity settings with refraction raised to 120%, dispersion at 63, full edge highlight and zero lens blur. The live page underneath keeps a separate soft frost. A device-density displacement map follows the measured capsule and bends only its perimeter. The profile separates RGB channels at the rim, while all five icons remain vector artwork at full opacity. The map is local, reused until a size or density change, and contains no screen data. WebKit uses a neutral material because its compositor can accept the filter syntax without painting the effect. Extra contrast and reduced transparency retain solid controls.

The 3× test pattern revealed a hard rectangular seam when the browser resolved SVG percentages against a zero-sized definition. Filter and image extents now use the real navigation dimensions. Geometry tests failed at 100% before the change. The resize test checks for the new dock after the keyboard closes before requesting Home. An independent review covered the updated optics.

The [prior Duo job](https://github.com/nasrinaiv0/movo/actions/runs/49058555229) compiled both native targets and launched MOVO. Screenshot capture failed because the simulator advertised two displays. The harness now reads the display IDs and resolutions reported by simctl, captures both images and validates each PNG. XCTest still requires an expanded full-width window. The [previous Android build](https://github.com/nasrinaiv0/movo/actions/runs/49058548960) passed and the [iOS workflow](https://github.com/nasrinaiv0/movo/actions/runs/49058548962) reached iPad testing before cancellation.

The 120% revision passed the production build, 2,147 Jest tests in 313 suites, 14 Node checks, 45 simulator smoke script tests and five toolchain tests. The English and Arabic browser runs each passed 37 checks, followed by nine Chromium and eight WebKit glass scenarios. At 390 × 844 and 3× density, the 56 px dock used a 1,086 × 168 map and a 13.43 px maximum green-channel displacement. Inspection covered the striped pattern, both browser renderings and a six-second Home scroll with fictional data. Physical devices and native simulator acceptance remain separate.
