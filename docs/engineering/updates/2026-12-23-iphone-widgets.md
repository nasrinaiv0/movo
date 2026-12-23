# iPhone Home Screen widgets in the store build

Claude · [#504](https://github.com/nasrinaiv0/movo/pull/504) · 23 December 2026 · Draft

The owner wants people to add MOVO widgets to the iPhone Home Screen in square, medium and large. The widget code existed, but only a separate unsigned test build contained it, and the release checks refused any extension. This connects it to the signed build, repairs faults in the widget, and makes the setup inside MOVO one button.

## What people see

- Menu → Widget gallery → open a card → **Show on Home Screen**. Then hold the Home Screen, tap Edit → Add Widget → MOVO, choose square, medium or large, and pick the card.
- 24 cards. The square one shows the figure, the medium one adds the plush mascot or two extra lines, the large one adds the graph and detail.
- Amounts stay hidden until the person turns on "Show amounts" for a card. App Lock and protected profiles always hide them.
- Needs iOS 17 or later.

## Faults repaired

| Fault | Now |
| --- | --- |
| The medium card needed about 40 points more height than it has | Its own side-by-side layout |
| An expired card became an empty "Widget gallery" tile | It keeps its name and picture and says "Open MOVO to see this card" |
| A refresh while the phone was locked left the widget empty until MOVO opened | It tries again after 15 minutes |
| Hiding amounts from the widget kept it empty for up to 15 minutes after returning to MOVO | Returning always fills it again |
| Quick add stopped working when amounts expired | It carries no amounts, so its buttons always work |
| Saving a card and switching the Home Screen on were two separate steps | One button does both, then explains the last step |

## The signed build

- **Include the Home Screen widgets** is a new box in Build Apple Production IPA, off by default. The owner must first create the App Group and widget identifier in Apple Developer. The [steps](../../app-store/GITHUB_IPA_RELEASE.md#home-screen-widgets) are short and are done once.
- Off, the release project is what it was before this commit: both targets were compared once by hash with the previous version. A test checks that Off adds nothing to the distribution project or to any app file.
- On, the app and widget share only `group.com.nasrinai.movo`. The Watch app never joins. The run checks Apple's App Groups setting before it makes a profile, then checks the finished app: exactly one extension, its signature, profile, group, version, privacy manifest, 12 languages and artwork.
- Turning App Groups on makes the current App profile invalid. The next signed run needs **Reuse existing signing only** unticked, with or without widgets.

## Checks

- `scripts/apple-release/widgets.test.cjs` and `HomeScreenWidgets` in `test_release.py` are new. They cover the option, both targets, missing Apple setup, wrong or extra groups, renamed, missing or changed extensions, the handoff to delivery and the run form.
- Two older tests changed on purpose: `release.test.cjs` and `scripts/check-movo-release-ci.test.cjs` list the options in the run form, which now has four. The second one also checks that the widgets box is a plain yes or no, optional and off. The server found that second list, because the local run had left that test file out.
- Swift: `CardPacketTests.swift` compiles and passes. The widget files pass a syntax check here. Only a Mac can compile them, in the companion and iPhone workflows on this pull request.
- The companion workflow now draws the real layouts on an iPhone simulator with made-up amounts and keeps the pictures as **movo-widget-pictures**. The first Mac run compiled the app, the watch app and the widgets, then stopped at the drawing tool. That tool is built apart from the app, so the compiler skipped the widget code's iOS 18 checks. It now gets `-application-extension`, as the widget itself does.
- **Not proven here:** a signed build with widgets, the shared group on a real phone, StandBy, tinted Home Screens and VoiceOver. No Apple setting was changed.

- The iPhone simulator run now also photographs the loading screen on the first launch and on a return, for the [loading strip fix](2026-12-23-planning-and-iphone-fixes.md#loading-screen-without-the-pale-strip).

## Rollback

Run the next build without the box. The widgets leave the Home Screen and nothing else changes. To remove the feature, revert this commit; saved cards in MOVO keep working.
