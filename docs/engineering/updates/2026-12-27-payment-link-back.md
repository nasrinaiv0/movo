# A payment link's sheet no longer closes itself at launch

Claude · branch `fix/log-link-back-race-20261227`

## What happened

The iPad test of `main` ([run 52023594018](https://github.com/nasrinaiv0/movo/actions/runs/52023594018), commit c05071c2) failed once. It opens `movo://log?...` while MOVO is closed and expects the plans sheet "Unlock with Platinum". Home was shown without it for 90 seconds. The page had loaded normally, so this is not the white screen. #532, the change under test, contains no app code; the fault was there before.

## Cause

Opening a payment link changes the part of the address after `#`. WebKit fires `popstate` at once and queues `hashchange` as a later task ([`Document::enqueueHashchangeEvent`](https://github.com/WebKit/WebKit/blob/main/Source/WebCore/dom/Document.cpp)). `listenForDeviceBack` waited one zero-delay timer for `hashchange`. When the timer ran first, the link was taken for Back.

An iPhone cold start delivers the same link twice, through `appUrlOpen` and `getLaunchUrl`. The first opened the sheet. The second could then start closing it, and the 230 ms close removed it for good.

The order of events was reproduced in unit tests and in a browser. The failed run did not record these events, so the match with that run is an explanation that fits its recording, not a direct observation.

## Changes

- `src/lib/backNavigation.js`: a payment link is recognised by its address as soon as `popstate` arrives. Its history entry is marked, so coming back to the same entry later still counts as Back.
- `src/lib/native.js`: the same payment link within two seconds is handled once, like widget links and sign-in codes.

No change to accounting, records, sign-in, the plans or the database.

## Checks

- Five new tests: a late `hashchange` with both link forms, Back right after a link, Back to an address that still holds the link, and the double delivery. Four fail without the change; the one about an address that still holds the link guards behaviour that already worked.
- In a browser with `hashchange` delayed by 40 ms, the current app lost the sheet 5 times out of 5; with the change it stayed open 5 out of 5, and Back still closed it 5 out of 5.
- Locally: 2,385 and 1,098 app tests, 33 server tests, 66 script tests, the release and simulator script tests, typecheck and the strict build passed.
- The iPhone and iPad simulator tests on GitHub are pending.

## Limits

People get this with the next iPhone and Android builds. The website gets it when this is merged.

## Rollback

Revert the commit. No data or settings are involved.
