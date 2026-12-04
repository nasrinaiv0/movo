# 2026-12-04 — iOS acceptance: time budget for the first-run steps

## Purpose

Owner request: "fix the failed tests and merge them after make sure to prioritize security and quality."

After #376 merged, the `MOVO iOS build` run on `main` (5da7317c) failed in the **iPad** acceptance test with "Guest navigation did not become ready". The iPhone acceptance test in the same job passed, including the Appearance and Settings Back steps that #376 fixed.

## What the log shows

The test follows the real first-run controls before it opens Menu: Skip the guide, Skip the tour, close the plans sheet twice. Every one of those taps worked. On this cold iPad simulator, though, each tap took about 25–30 s:
- Skip at 54 s and 81 s;
- Close MOVO plans at 106 s and 138 s.

The loop has a fixed 90 s budget, and it ran out just after the last Close. Menu was not yet hittable within the 10 s that followed. #376's own iPad run, on a faster simulator, passed.

## Change (`ios/App/UITests/MOVOAcceptance.swift`)

- The first-run loop's budget goes from 90 s to 180 s.
- The loop still leaves as soon as Menu is enabled and hittable, so a normal run takes no longer than before.
- Unchanged:
  - Every step is still the real control: no injected storage, no skipped consent.
  - Every later assertion and its timeout.
  - The job's 60-minute limit.

## Back failure diagnostics

On #373 (an Android-only change, head 99fe683d), the iPhone run failed with "Appearance Back control is not actionable", even though #376's fix was included. `main`'s iOS run on 67772471 passed the same test. The full accessibility tree that #376 prints did reach the job log. The workflow, though, keeps only the log's last 120 lines, so the top of the tree was cut off. That top part shows whether the native top bar was hidden.

When either Back step fails, the test now also prints a short summary after the tree:
- every button labelled Back, with its frame and whether it is hittable;
- every native chrome button (`movo.chrome.*`);
- the screen's title text.

The next failure will then show which part was missing. Assertions and timeouts are unchanged.

## Tests

- This is a test-only change in Swift. It cannot be compiled outside the macOS runner; the `MOVO iOS build` workflow on this PR compiles it and runs it on iPhone and iPad.
- Jest, `tsc` and the strict build are unaffected; no web code changed.

## Data and security

No app code, data, API or permission change. The test still uses a disposable simulator, a guest with no sign-in, and no records.

## Rollback

Revert this commit.

## Remaining release gates

The `MOVO iOS build` workflow must pass on this PR.
