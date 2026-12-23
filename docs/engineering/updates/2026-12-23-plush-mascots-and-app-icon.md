# MOVO 2.0 ships with the drawn Aries and the plush zodiac

Claude · [#504](https://github.com/nasrinaiv0/movo/pull/504) · 23 December 2026 · Draft

The owner asked to take the 3D mascots out of #504, move them to the next pull request, use the default mascot, and publish the plush mascots here.

## 3D companions moved to #516

- **Out of this pull request:** the 3D engine, its light files, still pictures and clips, the Blender scripts, the "3D companion" switch with its name and scarf colours, and the extra moments that only appeared with it. All of it stays in draft [#516](https://github.com/nasrinaiv0/movo/pull/516).
- **Home, picker, Money lab, voice, profiles and sessions** show the mascot the person chose: the drawn Aries (the default), a plush sign, a Galaxy companion or their photo. This is the version people already saw with the 3D switch off.
- **Widgets** show the plush zodiac instead of pictures of the 3D models. File names, sizes and the six positions are the same, so the iPhone and Android widget code did not change. `scripts/companion/widget_poses.py` makes the sheets.
- **Characters card styles** show the plush zodiac on the same backdrops. A plush picture is 320 pixels, so it is drawn at up to 500 on a 1,284-pixel card, which a phone shows at about 1,050.
- A saved `companionMode`, `companionName` or `companionAccent` from testing is ignored. Nothing else in anyone's settings or records changes. Gold still includes the first five plush signs and Platinum all twelve.

## Rollback

Revert this commit. The 3D files and settings come back as they were, with no data change.
