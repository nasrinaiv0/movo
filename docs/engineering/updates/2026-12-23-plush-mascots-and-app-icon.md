# MOVO 2.0 ships with the drawn Aries and the plush zodiac

Claude · [#504](https://github.com/nasrinaiv0/movo/pull/504) · 23 December 2026 · Draft

The owner asked to take the 3D mascots out of #504, move them to the next pull request, use the default mascot, and publish the plush mascots here.

## 3D companions moved to #516

- **Out of this pull request:** the 3D engine, its light files, still pictures and clips, the Blender scripts, the "3D companion" switch with its name and scarf colours, and the extra moments that only appeared with it. All of it stays in draft [#516](https://github.com/nasrinaiv0/movo/pull/516).
- **Home, picker, Money lab, voice, profiles and sessions** show the mascot the person chose: the drawn Aries (the default), a plush sign, a Galaxy companion or their photo. This is the version people already saw with the 3D switch off.
- **Widgets** show the plush zodiac instead of pictures of the 3D models. File names, sizes and the six positions are the same, so the iPhone and Android widget code did not change. `scripts/companion/widget_poses.py` makes the sheets.
- **Characters card styles** show the plush zodiac on the same backdrops. A plush picture is 320 pixels, so it is drawn at up to 500 on a 1,284-pixel card, which a phone shows at about 1,050.
- A saved `companionMode`, `companionName` or `companionAccent` from testing is ignored. Nothing else in anyone's settings or records changes. Gold still includes the first five plush signs and Platinum all twelve.

## Bigger app icon with one-colour fireworks

- **Same size everywhere.** The wallet is 78% of the visible tile on iPhone, Android, the watch, the web app, the browser tab, the badge icons and both store pictures, up from 62% on iPhone and the web and 65% on newer Android phones. That is about the largest size that stays inside the 66 dp circle Android keeps visible on every icon shape.
- **Centred on the wallet.** The owner asked to centre it by the wallet's own sides. The clasp that sticks out on the right is not counted, so the space left and right of the wallet is equal (110 and 110 pixels on the 1,024-pixel iPhone icon).
- **Fireworks.** Thin, faint bursts of many sparks open around the wallet with small stars between them, in one colour: green on the standard icon, and the badge's own colour on the dark ones. The owner sent a bank's icon as the example of the style. These bursts are MOVO's own, drawn by code, and copy none of its picture. The browser tab icon leaves them out, since sparks turn to noise at 32 pixels.
- **Platinum.** The supplied version mixed rose, aqua, yellow and lilac, which turned olive and brown on the dark half. Platinum is now white metal with one cool sheen, from ice blue to a hint of violet. The script colours it from the silver artwork, which has the same shape and shading. The Platinum badge, its rim, the loading logo and the Platinum tab colour use the same blend.
- `scripts/app-icons/launcher-icons.py` makes all 105 files from the supplied Shadow HD masters, which are unchanged. `launcher-icons.json` holds the reviewed bytes, and the existing iPhone, Android, web and App Store checks compare against it.
- Android's themed icon uses the same size. Installed web apps on Android get a separate maskable picture, so the system no longer shrinks the icon onto a white circle.
- Seasonal store builds replace the wallet and its fireworks together.
- `render.cjs`, `ios-splash.py` and `android-launcher.py` are gone. They would have put the smaller icons back.
- **Phones show the new icon after the next app build** from TestFlight or Google Play. The picture on the Google Play listing is uploaded by hand from `store/google-play-icon.png`.

## Turning the fireworks off

Owner console, App experience, Holiday theme: **Fireworks behind the app icon**. It is on until the owner turns it off, and can be turned on again.

- **Stored** as `iconFireworks` in the existing `seasonal_theme` setting, so no database change is needed. A row without it means on. Older app versions ignore it.
- **Website:** the icon for new home screen shortcuts and the pictures in Settings follow when MOVO reads the setting: at launch, on return, and within about 15 minutes while it is open. Shortcuts that people already added keep their picture until the browser refreshes it.
- **iPhone and Android:** both looks of every icon are in the app. A phone that shows the other look asks once in the middle of the screen, and one tap switches it (see [Updates in the middle of the screen](#updates-in-the-middle-of-the-screen)). The app never switches by itself: iPhone shows a system message at every change, developers report App Review refusals for icons that change without a request, and some Android launchers move the icon. "Not now" keeps the current icon, and that look is not offered by itself again. The offer stays in Notifications for as long as the phone shows the other look.
- **Not covered:** the watch and store pictures change only with an app update, and app versions before this one have no plain icons.
- **Never remove an Android launcher alias that has shipped.** Android remembers which one is on. Deleting it in a later version would leave MOVO without an icon on that phone.

## Updates in the middle of the screen

The owner asked never to change the header for updates, and to show them in the middle in a tidy sheet, as a device notification and as an in-app notification. This covers the owner's message (owner console, App experience, **Announcement**) and the new icon. Both were cards under the Home header.

- **Sheet** (`components/UpdateSheet.js`): a picture, a title, the text and one main button. It opens on Home about a second after Home is ready, one update at a time, the owner's message first. It waits for anything else that is open or about to open: setup, App Lock, the guide, a bill reminder, another sheet. If one of those opens first, the update steps aside and comes back later without counting as seen.
- **Notifications:** each update is also a notice with the unread dot, kept while the update applies. Opening the icon notice opens the sheet again. Hiding balances hides amounts, not these texts.
- **Device alert:** uses the alerts people already turn on in Settings, with quiet hours and the "NasrinAI Updates" switch respected. MOVO sends it from the phone when it opens or returns and first hears of the update. It cannot arrive while MOVO is closed, because MOVO has no push service.
- An update is new on a device when that device first sees it, so a message saved days ago is not skipped as old.
- Closing a message is remembered for that saved version on that device, as before. Saving a new version shows it again.
- Nothing is stored in the account and no database change is needed.

## Sign-in logos

The Apple logo had empty space around it, so it looked smaller than Google's. Both are now the same height on the web, Android and iPhone.

## Checks

- Icon, store picture, App Store packaging, offline worker and seasonal generator tests pass on the new files.
- Every icon was viewed with iPhone, circle and rounded masks, down to 29 pixels.
- The Android icon switch runs in Java with all ten icons, including a refused change, a rollback and a stale launcher. The update sheet, the picker, the owner switch and the website icons have component tests. The sheet, both notices and reopening from Notifications were also run in the packaged app in light, dark, Arabic, landscape and the largest text on a 320-pixel phone.
- Not checked: the icon, the one-tap switch and the device alert on a real phone.

## Rollback

Revert this pull request's commits for the part you want back. The 3D files and settings, the earlier icons and the logo return as they were, with no data change.
