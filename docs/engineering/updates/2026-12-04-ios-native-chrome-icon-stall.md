# 2026-12-04 — iOS top bar no longer waits on a stalled icon

## Purpose

Owner request: "fix the failed tests."

The `MOVO iOS build` XCUITest (`ios/App/UITests/MOVOAcceptance.swift`) failed now and then with "Appearance Back control is not actionable". The latest case was on PR #373 (run 47159515893, attempt 2); it also happened once on #374. The XCTest log shows that no `Back` button existed anywhere in the app for the full 20 seconds, while the Appearance screen itself was on screen and hittable. The same guest flow in a browser build of `main` always has the Back button and no open dialog. So the missing control is the native Liquid Glass top bar, which had not been updated for the new screen.

## Cause

`startNativeChrome` (`src/lib/nativeChrome.js`) turns each header and dock icon into a PNG before it calls `MovoNative.setChrome`. It does this by loading the icon as a `data:` image. The promise resolved only on `load` or `error`, and it was cached per icon. If WKWebView left that image without either event, every later sync awaited the same pending promise. The native bar then never received the new screen: it kept the previous title and showed no Back control. The web header stays hidden behind the native bar, so the app had no Back control at all.

The CI artifact with the failure screenshot cannot be downloaded from this environment. So this cause is inferred from the log and the code; it has not been seen directly. The change below removes that failure mode either way.

## Change

- **`src/lib/nativeChrome.js`.** Each icon render now has a deadline, `ICON_TIMEOUT_MS` (1.2 s). After it, the bar is sent without that icon:
  - Back uses the native chevron.
  - An action keeps its accessibility label and has no image.
  - A timed-out render is removed from the cache, so the next sync tries the artwork again.
  - If artwork is missing and the page stays still, the mirror retries on its own, at most 3 times about 1 s apart. Any page change resets that count. A page change also replaces a pending slow retry with the usual 50 ms update, so a retry never delays a new screen.
  - Icons that load are cached as before.
  - The other safeguards are unchanged: generation checks, the web-navigation fallback, and the tap checks.
- **`ios/App/UITests/MOVOAcceptance.swift`.** When a Back step fails, the test now also prints `app.debugDescription` to the job log, as well as attaching the screenshot. The assertions and timeouts are unchanged.

## Tests

`src/lib/nativeChrome.test.js` has two new tests, 17 in total.
- **Stalled icon.** jsdom never fires `load` for these images, so this reproduces a stalled decode. Once the deadline passes, the Appearance header still reaches `setChrome` with `back: true`, and the next screen arrives too. Without the fix, `setChrome` is never called and this test fails.
- **Retry.** The first decode stalls and later ones load. With no page change, the retry delivers the real Back artwork, then stops.

Also run: the full Jest suite, `tsc --noEmit` and the strict build. The Swift change is diagnostics only; it is compiled by the iOS workflow on this PR.

## Data and security

- No data, schema, API or permission change.
- The native tap checks are unchanged. A tap still clicks only the live, enabled web control with the expected label, and never while a dialog is open.
- The new log output in the XCUITest comes from a disposable CI simulator. That run uses a guest with no sign-in and no records.

## Rollback

Revert this commit. Only the icon deadline, the retry and the test diagnostics are removed.

## Remaining release gates

- The `MOVO iOS build` workflow must pass on this PR.
- The cause is inferred, not observed (see Cause above). If "Appearance Back control is not actionable" happens again, the job log now contains the accessibility tree, which shows what the native bar was exposing.
- Separate from this change, CoreSimulator `simctl launch` / `openurl` timeouts in `scripts/ios-simulator-smoke.py` still fail some runs, and some recent `main` runs were cancelled while waiting for a macOS runner.
