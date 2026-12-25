# iPhone: open the first page again when its process ends early

Date: 2026-12-24 · Branch `feat/ios-widgets-siri-20261223` · Author: Claude, for the owner

## Purpose

In 2 of 11 simulator runs that time the first picture, MOVO stayed white in both of the run's launches ([51580763105](https://github.com/nasrinaiv0/movo/actions/runs/51580763105) and [51357830144](https://github.com/nasrinaiv0/movo/actions/runs/51357830144)). The web view was there but held no text or buttons. One more run drew after 23 seconds, the other eight after 3.7 to 7.

## What was found

MOVO's pages run in a separate WebKit process. When iOS ends that process, Capacitor calls `reload()` on the web view. WebKit reloads the current page of its history. Before the first page has opened there is none, so WebKit starts an empty process and loads nothing (`WebPageProxy::launchProcessForReload`, "no current item to reload"). The app then stays white until the person closes it. This can happen on any iPhone, for example when memory is short during launch.

**Not known:** whether this caused the two white runs. They kept no WebKit messages. Both launches of each run were white, which also fits a process that hung or could not start on that Mac. This change does not cover a process that hangs.

## What changes

- `MovoWebView.reload()` asks for the first page again when no page has opened yet, at most three times. After a page has opened, `reload()` works as before.
- After every simulator run, `scripts/ios-simulator-smoke.py` prints WebKit's own steps for MOVO: process started, load asked for, page opened, process ended. The next white run will show which step is missing.
  **Correction, 25 December:** this printed nothing in all 11 runs that used it. [A record that MOVO writes itself](2026-12-25-ios-page-record.md) replaces it.

## Paths

`ios/App/App/MainViewController.swift`, `ios/App/UITests/MOVOAcceptance.swift`, `scripts/ios-simulator-smoke.py`, `scripts/test-ios-simulator-smoke.py`

## Checks

- `testWhiteFirstPageOpensAgain` ends the page's process before the first page opens and expects MOVO's text on screen. The call that ends the process is private to WebKit. It is compiled only into Debug simulator builds, and a script test checks that.
- Script tests cover the new record, including when nothing was recorded or the tool fails.
- Not checked: the same test without the fix. The dead end was read in WebKit's public source, which can differ from the version in iOS 27.2.

## Data and security

The record holds process numbers and WebKit's step names from an empty simulator. Release builds only write "MOVO opens its first page again" and the try number to the system log. No account, server, permission or entitlement changes.

## Rollback

Revert the commit. Nothing is stored.
