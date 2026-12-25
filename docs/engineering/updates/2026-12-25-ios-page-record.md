# iPhone tests: a page record that records

25 December 2026 · Claude · `fix/ios-header-title-20261224`

## What was wrong

Two simulator runs stayed white on 23 and 24 December and left no trace of why. On 24 December the test script began to ask the simulator's system log for WebKit's messages. That question came back empty ("nothing recorded") in all 11 runs that asked it, so the next white run would have been unexplained too. Why the log is empty is not known.

## What changed

- `MovoWebView.recordPages()` notes each change of the page's state in `Documents/movo-pages.log`: whether WebKit has started a process, whether it is loading and how far, and whether a page has opened.
- `scripts/ios-simulator-smoke.py` reads that file after every run and prints one line for each launch. The layout record next to it has worked this way in every run.

| What the record shows | Meaning |
| --- | --- |
| process 0 to the end | WebKit never started a process on that Mac |
| loading, no page open, nothing after it | the process hung |
| a new process number | the process ended and was started again |

## Limits

This explains a white launch. It does not prevent one. The cause of the two white runs is still not known.

## Checks

- Script tests: one line for each launch, an empty record, no record, a failing tool.
- A script test checks that neither the file name nor the WebKit call it uses is in a Release build.
- Swift is compiled only on GitHub's Macs. The first run of this branch must show a filled record.

## Data and security

Debug simulator builds only. The file holds states and process numbers, never an address, a page's text or a person's data. No account, server, permission or entitlement changes.

## Rollback

Revert the commit. Nothing is stored on a person's device.
