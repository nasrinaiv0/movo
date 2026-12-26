# iPhone: page titles stay readable while scrolling

**Date:** 2026-12-24
**Branch:** `fix/ios-header-title-20261224`

## What was wrong

On iPhone, a row scrolled under a page title could be read through it. On Settings, "Display & Layout" showed behind the word "Settings". A simulator picture from #519 shows it, and `main` had it before #519.

The title is drawn by iOS. `UIScrollView.topEdgeEffect` with the soft style blurs strongly behind the clock and lightly at the height of the title. MOVO's rows are pale cards with dark text, so that light blur was not enough. The hard style draws a dividing line, which the owner ruled out.

## What changes

- `GlassChrome.swift` has a `TitleWash` view under the header. It fills in with the page's own colour behind the title and fades to clear 20 points below the bar, so there is no line.
- It is clear while the page rests, so the scenery stays whole. It fills in over the first 20 points of scrolling.
- Home is unchanged: it has no title in this bar and keeps its own header.
- `nativeChrome.js` sends the page's colour (`--bg`) with the header, so every theme and tint gets its own.
- The wash never takes a tap. It hides and fades together with the header.

iOS's own blur stays as it was. The web and Android headers are not touched.

**25 December:** the first simulator picture ([#524](https://github.com/nasrinaiv0/movo/pull/524)) showed the title clearly, with a very faint trace of the row beside it (about 13 of 255 grey levels). The wash behind the title is now 94% instead of 88%, which should halve that trace. The next simulator picture must confirm it.

## Tests

- Jest: the page colour is sent and follows a theme change; the wash is limited to pages with a title.
- iPhone simulator (`MOVOAcceptance.swift`): Settings is scrolled until "Display & Layout" lies under the title, a picture is kept, and the test fails when any text shows beside the title.

## Data and security

No data, account, network or permission change.

## Rollback

Revert the commit and make a new iPhone build. An older app ignores the colour the page sends.

## Before release

The change reaches iPhones with the next App Store or TestFlight build, which the owner starts.
