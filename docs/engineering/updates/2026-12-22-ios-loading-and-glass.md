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
- The soft blur of the mascot and greeting under the header is UIKit's scroll edge, which the owner asked for earlier. On Home it now starts only once the page scrolls (second round, below). The thin light edge UIKit draws on the header capsule remains.
- Picture, Live and premium card styles stay withheld on iPhone under `assetRights.js`; fetched Google icons are covered below.
- 7-Eleven and loyalty cards stay generic, because their stripes copy a merchant's look.
- The CSS minifier drops `animation-timeline`. A first version of the pill fade used it and hid the pill for good in the built app, so the fade uses an `IntersectionObserver`.

## Evidence

- Built with `npm run build:app-store` and viewed at 402 x 874 with emulated native bars, in light and dark: Home at rest and scrolled, the filter sheet, Wallet and NasrinAI.
- Pill opacity in the built app: 1 at rest and after 60px, 0 from 90px, with and without Reduce Motion.
- The loading animation was sampled 24 times: one logo each time and no mixed colours.
- **Not proven here:** Swift cannot be compiled on Linux. `ControlGlass.swift`, `SheetGlass.swift`, the tab bar with 28pt icons and the real glass need a hosted iPhone run and a look on a phone. Key case: iPhone in dark mode, MOVO in light, filter sheet open.

## Rollback

Revert this branch's commits. No data, server setting or migration changed.

## Second round, same day (owner)

| Request | Change |
| --- | --- |
| Use fetched Google favicons on iPhone, as on the web | `isGoogleFavicon` / `logoSourceAllowed` in `assetRights.js` admit only `https://www.google.com/s2/favicons`. Bundled logo packs, inline marks, a site's own `/favicon.ico`, picture, Live and premium styles are still excluded, and the App Store bundle check is unchanged. The trademark notice now also appears in the iPhone Wallet. |
| Header, mascot and buttons must be aligned | On iPhone the web header moves up so mascot, greeting and native buttons share the centre line of UIKit's bar. The mascot is 48 to 84pt tall, whatever fits below the clock. The balance card moves up with it. |
| (follows from the above) | UIKit softened the area under its bar even at rest, which would have blurred the mascot. `top.edge` now holds that effect back on Home until the page scrolls, and leaves it off under a pinned picture header. Other screens are unchanged. |
| Remove the red dot on the Home tab | Removed from the dock and side bar on every platform. The bell keeps its dot. |
| Slimmer bottom bar | UIKit has no height setting for its 62pt capsule. The whole system bar is scaled evenly to 54pt, with 47pt targets, and icons are drawn larger by the same factor so they stay 28pt. |
| (found while checking) | The plain Home header stuck to the top while scrolling and floated over the cards; it now scrolls away under UIKit's blur. The Plus was sent as finished grey artwork while UIKit draws the other icons black; it is now a template like them. |

Google receives the requested site name (for example bpi.com.ph) and the phone's network address when an icon loads. Section
11 of the privacy policy already covers icon services. This is an owner decision, not evidence that brand owners agreed.

Checked in a browser with the built iPhone bundle: ram, galaxy, plush and photo mascots, picture headers, a hidden balance
card, Arabic, 320 to 440pt widths and the largest text; the greeting's centre matches the bar's in every case, and the drawn part of each measured mascot (galaxy, ram, plush) is
within 2pt of it. On iPad the mascot keeps its own row below the bar. Icons loaded
in Wallet (8 of 8), Transactions, Subscriptions, Stocks and Crypto. Hosted iPhone run 51099989494 passed on `9f7611eb`,
before this round; GitHub cancelled its iPad job without a Mac. The scaled tab bar and delayed header blur need a new hosted
run and a real phone; `MOVOAcceptance` now captures Home at rest and scrolled and checks the greeting's line.

Hosted iPhone run 51107351692 on `4d30ca89` showed the scaled bar rendering correctly (47pt items, equal 18pt margins, sharp
icons, black Plus) but stopped at the lens inset check: 13.05pt against a 12pt limit, before the Home captures. The bar's frame
had been made 5pt taller than UIKit's own size. It now keeps UIKit's exact size before scaling; the test limit is unchanged.
Its iPad job was cancelled without a Mac.
The run's recording passed through Home: the greeting and native buttons shared one centre, 86pt from the top. The ram's
Christmas bonnet made its artwork taller, so the ram sat about 7pt high; the dressed ram is now centred on its own.
Run 51113829587 on `a5553846` got no Mac in two attempts, so the corrected bar frame is still unproven on a simulator.

Hosted run 51172209661 on `38b447a7` passed on iPad. On iPhone the app compiled, installed and passed every step up to
Wallet, including the bar height and lens inset that had failed before, then stopped at the new Home check: "Home greeting
missing". The cause was the check, not the app. It ran at 22:24 on the Mac and Home says "Hello" from 22:00 to 05:00, while
the check only accepted greetings that begin with "Good". It now accepts all four greetings, and `HomeHeaderEdges.test.js`
compares that list with the app's greeting for every hour. The Home captures and the greeting's line still need this new run.

## Frozen native bars, 2026-12-23

Hosted run 51216790972 on `54a61200` passed on iPad and failed on iPhone: "Wallet filter missing". The recording and timed log show why.

- 59.0s: Settings opens. The native header still says Menu on Settings, on Appearance and on the way back.
- 63.7s: `nativeChrome.js` stops waiting (4.2s) and shows the web header again, underneath the native one.
- 83.5s: a slide on the native bar selects Wallet. The page stays on Menu.
- 86.2s: every held update arrives at once, and the bar jumps back to Menu.

Two faults, neither from the slimmer bar:

1. **A visible bar ignored taps.** After the deadline the page forgets its mirrored buttons, and each tab tap was refused until iOS caught up. A tab tap now opens the tab with the same name. It is still refused under a sheet, the lock screen or the setup gate, on a disabled tab, and with another name or none. Header actions still wait for a fresh update.
2. **One slow call could freeze both bars.** Capacitor runs every plugin call on one serial queue, so `setChrome` waits for whatever is ahead of it. MOVO's Keychain and Face ID calls ask another process and waited there. They now run in order on a queue of their own (`deviceQueue` in `MovoNativePlugin.swift`). Queries, key names and accessibility are unchanged.

**What is proven.** The freeze and the refused tap are in the recording. The built page was replayed with a pretend bridge that has one serial queue, as Capacitor does:

| Replay | Result |
| --- | --- |
| Queue blocked for 27s from the Settings tap, old build | Same as the recording: doubled header, Wallet selected, Menu open |
| Same block, fixed build | Wallet opens and stays open |
| The session check's Keychain read, already waiting when Settings is tapped, takes 27s, fixed page code | The same frozen header; Wallet opens |
| A Keychain read made after Settings opened takes 20s | No frozen header on Settings |

**What is not proven.** The failed run kept no log of native calls, so the call that stalled is not named. The Keychain read is the likely one: with Menu idle, it and an in-memory Preferences read were the only calls seen in the replay, and it matches the recording. Other plugins still share the queue. `MOVOAcceptance` now prints on every run whether the native header is stale on Settings and on Appearance, so a pass that hides a freeze can be seen. No check is looser. Keychain and Face ID need a look on a real iPhone.

`nativeChrome.test.js` and `nativeSecurityContracts.test.js` cover both changes and fail without them. Checked here: 368 suites and 2,846 tests, typecheck, strict web build, `build:app-store` with its audit, and the 78 simulator script tests.

Rollback: revert the commit. No stored value changes.
