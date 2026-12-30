# Keep Welcome capture within the existing deadline

30 December 2026 · Codex · [#546](https://github.com/nasrinaiv0/movo/pull/546)

## Diagnosis

The [iPhone job](https://github.com/nasrinaiv0/movo/actions/runs/52673081889/job/163067186050) ran the suite after three unassigned requests. Nine tests passed. The guest flow failed at Welcome. The [saved screenshot and log](https://github.com/nasrinaiv0/movo/actions/runs/52673081889/artifacts/18216993425) show readable Sign up and Sign in titles. Both contrast results were true. Four accessibility queries and the capture took 16.24 seconds, from 71.60 to 87.84 seconds. The same queries and capture took under a second in the [earlier passing run](https://github.com/nasrinaiv0/movo/actions/runs/52663074562). The existing ten-second deadline correctly rejected the late result.

## Change and checks

The guest test already takes an accessibility snapshot to identify Skip. Take the two web button rectangles from that snapshot. If the first image is still fading, refresh the entire snapshot between samples. Missing, duplicate and non-web rectangles cannot satisfy a crop. Keep the same pixel thresholds, single saved frame, ten-second and overall deadlines, and real sign-in and back actions. This changes test code only.

The new host regression failed against the four-query implementation. All 89 simulator harness tests passed after the change. Added a native XCTest for partial, duplicate, native and fresh sets of controls. Check the actual iPhone and iPad results and saved images for this revision before merging.

If XCTest changes the web hierarchy, hold the release and inspect the failing capture. To roll back this change, revert this test commit separately from the development dependency patches. No signing settings, user data, app code or workflow permissions changed.
