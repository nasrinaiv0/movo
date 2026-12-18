# December 17, 2026 · Store CI simulator fixture

Codex · [PR #482](https://github.com/nasrinaiv0/movo/pull/482) · The host checks for Phase 1 and iOS smoke showed repeated 60-second waits before any real device work. The shared `settle_after_boot` helper bound the original sleeper at import. Patching `time.sleep` later missed that default in four fake launches.

Changed only `scripts/test_integrated_harness.py`, this record and `docs/PR_PROGRESS.md`. Supply a deterministic clock and the test sleeper to the actual settling calculation. Assert the full post-boot, post-launch and deep-link delays. No simulator or app code, real timeout, device evidence checks, financial logic or database changes.

- Before, `timeout 5s python3 -m unittest discover -s scripts -p 'test_integrated_harness.py' -v` exited 124 during the first fake iPad settling wait. After, the same command passed all 12 in 0.020 seconds.
- `python3 -m unittest discover -s scripts -p 'test_*.py'` exited 0 with 39 passes in 0.033 seconds.
- `python3 scripts/test-ios-simulator-smoke.py` exited 0 with 60 passes in 0.043 seconds. Malformed screenshot warnings come from deliberate negative cases.

The test change cannot provision macOS runners. Await actual iPhone and iPad runs and separate signed-device verification. Revert this test-only change to restore the previous timing. No release authority or store evidence was granted.
