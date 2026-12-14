# Keep iPad consent reachable after slow setup taps

Codex · December 13, 2026

## Reproduction and scope

[Exact-main iOS run 49136198613](https://github.com/nasrinaiv0/movo/actions/runs/49136198613) tested `e672516781a16da35673bfe47f7f0bacc2ba1a02`. iPhone passed. The [first iPad job](https://github.com/nasrinaiv0/movo/actions/runs/49136198613/job/151150409793) timed out at simulator launch after cold recovery. The [second job](https://github.com/nasrinaiv0/movo/actions/runs/49136198613/job/151159126801) launched and failed the guest Menu assertion at line 139 of `ios/App/UITests/MOVOAcceptance.swift`.

The second trace began checking Close MOVO plans at 202.28 seconds and completed that tap at 219.07. At 220.36 XCTest started checking for Menu. The accessibility dump contained the unchecked agreement switch and disabled Accept and continue button. Repeated accessibility queries and earlier successful taps had exhausted the shared 180-second first-run deadline. Menu cannot be available until guest consent succeeds. The trace shows a test orchestration defect. It gives no evidence that the earlier simulator boot problem is resolved.

## Implementation and privacy

- `ios/App/UITests/MOVOAcceptance.swift` reads one accessibility snapshot per poll. It selects the presented setup sheet before any underlying Menu. It waits up to 45 seconds per transition across the four possible steps, retaining the existing 180 seconds of readiness waits. Prior taps cannot consume a later screen's wait. An unchanged closing sheet cannot be tapped twice.
- The synthetic guest must still interact with the actual checkbox and enabled consent button. The test still checks Menu, native layout, settings, financial planning and the Platinum deep-link gate. No change to app code, storage, data, privileges, signing, simulator boot timeouts or retry policy. No new logging of form values.
- An XCTest for the observed transitions includes a closing sheet, disabled navigation and the subsequent legal prompt. `scripts/test-ios-simulator-smoke.py` also guards the invocation in the real flow.

## Evidence and limits

| Check | Result |
| --- | --- |
| Focused Python contract against the original driver | Exit 1 as expected, shared deadline still present |
| `python3 scripts/test-ios-simulator-smoke.py` and `python3 scripts/test-ios-toolchain.py` | Exit 0, 52 and 5 tests |
| `python3 -m unittest discover -s scripts -p 'test_*.py'` | Exit 0, 39 tests |
| `node --test scripts/check-ios-release-readiness.test.cjs scripts/check-movo-release-ci.test.cjs scripts/movo-release-evidence.test.cjs` | Exit 0, 27 tests on Node 26.14.0 |
| `node scripts/check-ios-release-readiness.cjs` and `git diff --check` | Exit 0, source contract and whitespace |
| Swift compilation and actual simulator screenshots | Require both hosted iOS jobs. This Linux environment has no Xcode. |

Keep the release blocked until both simulator families and the aggregate pass on the actual candidate. Owner review and the separate signed-device checks remain required. Revert the two test files together to roll back. No database operation or production change.
