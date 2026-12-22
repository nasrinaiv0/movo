# iPhone fixes from the owner's screenshots, 2026-12-22

Branch `fix/ios-loading-icon-and-glass-20261222`, from main `5b8c49f2`. Requested by the owner with eight iPhone screenshots.

## What changed

| Reported | Cause | Fix |
|---|---|---|
| The loading icon mixed colours | One drawing changed the ink of each part at different moments, and a pale stroke surrounded it | Three complete logos (green, black, platinum) take turns. Only one is drawn at rest and none has an outline. The native launch and privacy pictures are the green logo |
| "Filter Home by month and year" was dark grey in the light theme | `.sheet` painted only a gradient, so its computed background colour was transparent black. The iPhone glass was tinted with that | The sheet keeps a solid colour under its gradient, the bridge never sends a transparent tint, and the glass container follows MOVO's own light or dark theme |
| Dark slab with a hard edge under the Home header while scrolling | Home's web header stays in the page on iPhone, and its own scroll tint and blur ran underneath UIKit's | The web layers are off under the native header |
| The month pill looked like a second capsule behind the header buttons | It scrolls with the balance card, directly behind them | It fades out just before it reaches the header (`useUnderHeader.js`) |
| Small bottom bar icons | 24pt artwork | 28pt, with the Plus scaled to match. Colours are unchanged. Back, header and rail icons stay 24pt |
| NasrinAI should use native controls | Web buttons | The four suggestions, the shortcuts, and send are drawn as UIKit glass buttons. Attach and the resting microphone are native but bare, following the owner's earlier choice of icons without a rimmed circle |
| Every bank had the same green card on iPhone | Bank logos are withheld from the App Store build. The card code read that as "unknown bank" | A bank MOVO knows keeps its own drawn colours, and MOVO's own drawn styles show as on the web |

## Boundaries

- The NasrinAI message box stays a web text field. iOS already supplies its caret, selection and keyboard, and its text must not reach the native bridge. Only fixed labels cross it; drafts and replies never do.
- Native faces are passive, as for the Wallet filters. The web button underneath still takes the tap and VoiceOver focus. A button that is clipped, wrapped, loading or partly covered stays a web button, and so does everything with Reduce Transparency on or the glass setting off.
- The soft blur of the mascot and greeting under the header is UIKit's scroll edge, which the owner asked for earlier. It remains, and so does the thin light edge UIKit draws on the header capsule.
- Real bank and merchant logos, picture and Live card styles and premium stickers are **still withheld** on iPhone. `assetRights.js` is unchanged. That needs the owner's decision about App Store rights.
- 7-Eleven and loyalty cards stay generic, because their stripes copy a merchant's look.
- The CSS minifier drops `animation-timeline`. A first version of the pill fade used it and hid the pill for good in the built app, so the fade uses an `IntersectionObserver`.

## Evidence

- Built with `npm run build:app-store` and viewed at 402 x 874 with emulated native bars, in light and dark: Home at rest and scrolled, the filter sheet, Wallet and NasrinAI.
- Pill opacity in the built app: 1 at rest and after 60px, 0 from 90px, with and without Reduce Motion.
- The loading animation was sampled 24 times: one logo each time and no mixed colours.
- **Not proven here:** Swift cannot be compiled on Linux. `ControlGlass.swift`, `SheetGlass.swift`, the tab bar with 28pt icons and the real glass need a hosted iPhone run and a look on a phone. Key case: iPhone in dark mode, MOVO in light, filter sheet open.

## Rollback

Revert this branch's commits. No data, server setting or migration changed.
