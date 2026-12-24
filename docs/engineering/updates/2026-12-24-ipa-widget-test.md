# Fix the widget-enabled IPA release test

24 December 2026 · Codex · `fix/ipa-widget-delivery-fixture` · [base b172562](https://github.com/nasrinaiv0/movo/commit/b17256212fa79462ecaed006c20be0da16ff6896)

## What failed

[Run #30](https://github.com/nasrinaiv0/movo/actions/runs/51428058388) stopped because the required iPad job had not passed. The [simulator checks](https://github.com/nasrinaiv0/movo/actions/runs/51357575379) subsequently passed for the same commit. [Run #31](https://github.com/nasrinaiv0/movo/actions/runs/51470851387/job/159059340125) passed that check, build number allocation and profile preparation. The Python release suite then failed in `test_delivery_uses_the_producer_notices_across_runners_and_rejects_tampering`. No archive or TestFlight upload followed.

The test builds a sample IPA without a widget extension. Its manifest correctly omits `widgetBundleId`. The test overlaid its settings on the job environment, leaving `MOVO_INCLUDE_WIDGETS=true` in place. The real verifier correctly rejected the mismatch before reaching the license checks.

## Change

Only `scripts/apple-release/test_release.py` changes executable code. The test simulates a widget-enabled runner even in ordinary pull request checks. It first requires the verifier to reject a widget request for the sample without widgets. It then supplies only the sample’s original settings and verified digest for the license and tampering checks. The temporary environment is restored after the test.

## Evidence

- Reproduced on the unmodified base with widgets on. The same isolated test passed with widgets off.
- Python release suite on Linux in the default environment and all eight combinations of Watch on/off, widgets on/off and internal upload requested on/off. Each run passed 47 tests and skipped the three macOS-only checks.
- Ran the real `release.py verify-internal` command with synthetic packages for all four Watch and widget combinations. Four matched. All 16 negative cases failed as expected for reversed or malformed widget settings, a wrong digest or an unrequested internal upload.
- Node 26.14.0 and npm 11.19.1. All 103 release contract tests and 18 wearable checks passed.
- Reverting just the environment isolation in memory reproduced the mismatch without any widget flag in the parent process. The patched test restored the caller’s environment.
- The original-only App Store web bundle compiled. Bundled cloud configuration, iOS source readiness and asset rights checks passed. See the PR for the full app suite and hosted checks.

## Risk and recovery

No app code, account data, migrations, workflow, signing credentials, entitlements, production verifier or upload policy changed. The checks used synthetic packages without Apple credentials. A Linux run cannot verify Xcode, a signed archive or Apple acceptance. After review, merge and successful checks on the new `main`, start a fresh protected workflow with the original selections. Confirm the signed artifact and the separate TestFlight result. Apple processing is a further step. Reverting the test change restores the false failure on widget-enabled jobs.
