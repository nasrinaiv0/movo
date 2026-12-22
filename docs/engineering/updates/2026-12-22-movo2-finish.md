# MOVO 2.0: closed Duo buttons, watch shortcuts and the open list

Claude · [#504](https://github.com/nasrinaiv0/movo/pull/504) · 22 December 2026 · Draft, not merged, deployed or released

## Closed iPhone Duo

Duo run [51067458600](https://github.com/nasrinaiv0/movo/actions/runs/51067458600) on `c4cfedaa` failed one of eight tests: Settings sat 22 pt off the tabs' centre line. Its pictures and video showed a real fault, not a timing problem. Home showed Search and a clipped gear with no bell, and in Arabic the gear lay over Search.

- **Likely cause.** UIStackView hides an item by forcing its height to 0. MOVO's buttons require 44 pt, so UIKit drops one of the rules and keeps it dropped. The log did not name the dropped rule, so this is inferred.
- **Fix.** Back, the page's buttons and spare tabs are now taken out of the strip instead of hidden in it. The single-button glass is a circle, not a lens.
- **Plus icon.** It was pure black beside grey tabs. It now takes the same tint as they do.
- **Tests.** The Duo walk checks every page button in each closed pose, on Settings and again on Menu: whole, on the strip's centre line, not overlapping, pressable. The job also reports any layout rule UIKit dropped.

## Watch shortcuts

Apple Watch and Wear OS had one button. They now also have Add income, Upcoming bills and Ask NasrinAI.

- A watch sends one of four fixed words or links. The phone keeps the same list and ignores anything else, including extra text.
- The phone waits for setup, sign-in and App Lock, then opens a blank entry, Bills or the chat. It saves nothing. If a form is open on the page, a request for Bills or the chat is dropped.
- No amount, account, name or token reaches a watch. The contract test now fails if a watch gains a way to receive or queue data.
- The watch text is English only, as before.

## Sign-out with widgets

In an iPhone build with the widget code but no shared App Group, clearing the cards failed. Signing out, resetting MOVO, deleting data and deleting the account all wait for that, so all four would have stopped. With no shared folder there is nothing to clear, so it now succeeds. The standard app has no widget code and was not affected.

## Security review

The changes in this pull request were read for account mix-ups, data leaving the device, links from other apps, deletion and server access. The sign-out fault above is the only defect found in this pass. This was a review by the author of part of the code, not an independent one.

## Before a merge

1. **Database: done.** The owner approved `20261219220000_movo_openrouter_budget.sql`. It was applied and checked on 22 December 2026 (hosted version `20261222181420`). Without it every receipt scan would answer "too many requests", and the OpenRouter fallback for chat and for backup voice transcription would be refused.
2. **OpenRouter key.** Give the key a spending limit of US$10 or less, with a monthly reset or none. Otherwise the server refuses every paid request, including backup voice transcription. Only the owner can check this.

A merge to `main` also publishes the website.

## Left for the owner

- Platinum product IDs in both stores, then a sandbox purchase.
- App Group and widget extension IDs for the iPhone widgets.
- Real devices: iPhone Duo opened and half-folded, paired watches, Live Activities, printing, sound, animation speed and battery.
- Native-speaker review of AI-drafted translations.
- Whether a watch may show balances, budgets or bills. Today MOVO promises that it does not.

## iPhone simulator job

On `c4cfedaa` the iPad job passed. The [iPhone job](https://github.com/nasrinaiv0/movo/actions/runs/51067478193/job/157688525804) passed all eight tests, then failed because Apple's tool needed more than 90 seconds to export the pictures on a slow Mac. An export that times out is now repeated once with a 240-second limit. A second timeout, any other export error, a failed test or a missing picture still fails the job.

## Also in this branch

The upload confirmation fix from [#514](https://github.com/nasrinaiv0/movo/pull/514) is merged in, so this draft stays conflict-free when it lands. Its scripts are unchanged here.

## Rollback

Revert this commit. No data or migration is involved.
