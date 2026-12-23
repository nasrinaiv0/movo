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
- **Fireworks.** Four small bursts open from behind the wallet in one colour: green on the standard icon, and the badge's own colour on the dark ones. They are drawn by code. The browser tab icon leaves them out, since rays turn to noise at 32 pixels.
- `scripts/app-icons/launcher-icons.py` makes all 81 files from the supplied Shadow HD masters, which are unchanged. `launcher-icons.json` holds the reviewed bytes, and the existing iPhone, Android, web and App Store checks compare against it. `--plain` makes the same icons without fireworks for a later update.
- Android's themed icon uses the same size. Installed web apps on Android get a separate maskable picture, so the system no longer shrinks the icon onto a white circle.
- Seasonal store builds replace the wallet and its fireworks together.
- `render.cjs`, `ios-splash.py` and `android-launcher.py` are gone. They would have put the smaller icons back.
- **Phones show the new icon after the next app build** from TestFlight or Google Play. The picture on the Google Play listing is uploaded by hand from `store/google-play-icon.png`.

## Sign-in logos

The Apple logo had empty space around it, so it looked smaller than Google's. Both are now the same height on the web, Android and iPhone.

## Checks

- Icon, store picture, App Store packaging, offline worker and seasonal generator tests pass on the new files.
- Every icon was viewed with iPhone, circle and rounded masks, down to 29 pixels.
- Not checked: the icon on a real phone's home screen.

## Rollback

Revert this pull request's commits for the part you want back. The 3D files and settings, the earlier icons and the logo return as they were, with no data change.
