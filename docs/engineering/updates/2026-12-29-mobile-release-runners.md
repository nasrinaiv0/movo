# Keep the signing Mac free while MOVO waits for simulator checks

29 December 2026 · Codex · `fix/mobile-runner-contention-20261229` · [main c1c6db2](https://github.com/nasrinaiv0/movo/commit/c1c6db2f418be186e5d4f44c6e2ae968bf008a72)

## Incident

[Apple](https://github.com/nasrinaiv0/movo/actions/runs/52418487057) passed the Linux request check. GitHub cancelled [release](https://github.com/nasrinaiv0/movo/actions/runs/52418487057/job/162148327521) with runner ID 0, no runner name and no steps. Delivery was skipped. [Play v231](https://github.com/nasrinaiv0/movo/actions/runs/52418964201/job/162149718138) stopped before allocating a number or loading the keystore. Both devices in the required [main simulator run](https://github.com/nasrinaiv0/movo/actions/runs/52414104672) had the same unassigned state across two attempts. The aggregate correctly failed. Both release runs had zero artifacts.

The original Apple workflow requested a Mac while the device checks were still pending. A Mac that started before the simulators could spend an hour polling for them. The Play job saw a completed failure while polling. The one-hour wait was also too short for two serial 60-minute jobs. GitHub controls runner availability. The logs do not establish the cause of the capacity shortage.

## Changes

- In `.github/workflows/apple-app-store-release.yml`, the request job on Ubuntu runs the existing read-only verifier after the source check. It can read workflow and pull request results. It has no signing environment or signing secrets. In `scripts/apple-release/preflight.cjs`, the protected job and all later checks verify current results immediately. A changed main, failed test, missing evidence or new pending check stops signing.
- In `.github/workflows/ios-build.yml` and the Apple release workflow, use [GitHub's concurrency queue](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/control-workflow-concurrency) for standard simulator, archive and delivery jobs across refs. Keep the separate test-only menu queue and the existing workflow and matrix limits. A busy queue can still delay a release.
- In `scripts/check-movo-release-ci.cjs` allow both Linux preflights 75 two-minute waits for pending results. The 150 minutes cover two 60-minute jobs plus 15 minutes per device for runner acquisition. Adjust step and job timeouts in both store workflows, including `.github/workflows/google-play-release.yml`. Preserve the time for compilation and signing. Each poll rechecks the main commit, review and environment policies, required workflows and actual job and step results.
- Keep the existing Xcode 27.2 selection, Play version history, Apple identity and first-attempt requirements, and all signing and delivery protections. No workflow write permission, automatic retries, credentials, customer data, schema changes, deployments or uploads.

## Validation and review

The regression tests in `scripts/apple-release/release.test.cjs` and `scripts/check-movo-release-ci.test.cjs` reproduced the missing Linux check, competing queues and early timeout. They also exercise delayed success past two hours, both devices unassigned, changed main, skipped XCTest, different commits and real test failures. A failed workflow cannot become successful through polling.

Node 26.14.0 passed 181 release tests. Python passed 193 tests and skipped three requiring macOS. The 19 wearable checks, Android toolchain pins, iOS readiness and store metadata checks passed. JDK 21 verified a disposable signed fixture and rejected unsigned, missing pin, wrong certificate, unsigned addition and modified payload cases. GitHub's official workflow parser 0.3.62 accepted the three workflows. Actionlint 1.7.12 flags only the newer `queue` property in the two workflows, which the [GitHub schema](https://github.com/actions/languageservices/blob/main/workflow-parser/src/workflow-v1.0.json) supports.

The production build completed with TypeScript and 3,511 passing app tests across 417 suites. The original-only App Store web bundle passed asset checks. Capacitor sync in isolated copies matched the iOS package manifest and both Android Gradle inputs. The nine Android launcher asset tests, 28 selection cases and Java compatibility fixture passed. No native distribution archive was signed or uploaded.

## Integration with the audited main branch

On 29 December Codex integrated [#544](https://github.com/nasrinaiv0/movo/pull/544) into [#545](https://github.com/nasrinaiv0/movo/pull/545) after main advanced to daa1f1a. The mobile implementation and tests remained unchanged. The [test AAB](https://github.com/nasrinaiv0/movo/actions/runs/52437534277) and [iPhone](https://github.com/nasrinaiv0/movo/actions/runs/52437534305/job/162212201460) passed on 266659f. GitHub allocated a separate Mac to iPad. Repeated the 181 Node and 193 Python tests on the integrated code, with the same three platform skips. The hosted checks must verify the updated branch again. Preserve the audit changes when reverting the mobile queue adjustments.

## Payment links on cold launch

On 29 December Codex inspected the [iPhone failure](https://github.com/nasrinaiv0/movo/actions/runs/52445146116/job/162246961287) at b4b2358. The unsigned build compiled. XCTest opened its synthetic Siri payment, MOVO relaunched, and the WebView returned. The recording and screenshot showed the guest Home screen. The expected Platinum offer did not appear within 90 seconds. The [test AAB](https://github.com/nasrinaiv0/movo/actions/runs/52445146091) passed on the same revision. The earlier [simulator run](https://github.com/nasrinaiv0/movo/actions/runs/52437534305) passed both families and the aggregate on 266659f.

The native listener used a fragment navigation to reach the payment handler. MOVO also handles Back on that navigation and depends on event ordering to distinguish it. The simulator evidence does not establish the exact lost event. Local regressions confirmed that the payment was visible in the WebView address during restore and could still open after sign-out.

In `src/lib/native.js` and `src/App.js`, send mobile log links directly to the existing handler in memory. Consume the request once when the workspace is ready, bind it to the restored session and clear it on sign-out or replacement. Coalesce the launch and open callbacks without blocking subsequent payments. Preserve web fragment handling, entitlement, key checks, duplicate detection and financial posting rules. No new persistence, logging, schema changes, signing permissions or change to XCTest.

The 54 focused tests in the native listener, parser, Back, automation and new app integration suites passed. They include cold and warm guest launches, both callback orders, stale deliveries, a later identical payment and sign-out during startup. The real iPhone and iPad checks must run on the new revision. To roll back this follow-up, revert the payment handoff and its tests together. That restores the history exposure and risk of losing native payment links.

## Release and rollback

Verify hosted checks for this PR and the exact merged main revision. A Mac may still be unavailable. For an unassigned device use [Resolve a hold](../../store-compliance/OWNER_RELEASE.md#resolve-a-hold) and check both families and the aggregate. Only then start fresh owner builds. Check signed device behavior and store processing separately. Revert this change together through review to restore the old queue and wait policies. No data rollback is involved.

## Mobile Safari queue

29 December 2026 · Codex · [#545](https://github.com/nasrinaiv0/movo/pull/545). The two device requests on [89c8fc7](https://github.com/nasrinaiv0/movo/actions/runs/52496302714) expired without a Mac while Safari had one. On 9924d88, [Safari](https://github.com/nasrinaiv0/movo/actions/runs/52499954029/job/162419019189) waited 15 minutes before GitHub cancelled it with runner ID zero and zero steps. The [iPhone job](https://github.com/nasrinaiv0/movo/actions/runs/52499954112/job/162423656370) had acquired a Mac in the meantime.

Reproduced the missing queue in the release contract. Place the capture job in the same GitHub concurrency group as device checks and IPA archives. The existing PR-level cancellation of superseded captures remains. No change to timeout, tests, evidence, release permissions or signing. Longer serial waits are possible. A hosted Mac still has to be available. All 66 focused release tests and nine toolchain tests passed. The short-label layout also passed 40 fixture checks and four motion checks. Verify the exact head and post-merge runs. Revert this scheduling commit to make Safari compete for a Mac again.

## Separate browser captures from native builds

29 December 2026 · Codex · [#545](https://github.com/nasrinaiv0/movo/pull/545) · Owner requested a fix for the yellow Safari job.

[Native tests on aa6776b](https://github.com/nasrinaiv0/movo/actions/runs/52523033313) passed both simulator families and the aggregate on Xcode 27.3. GitHub returned “The job was not acquired by Runner of type hosted even after multiple attempts” for the [Safari request](https://github.com/nasrinaiv0/movo/actions/runs/52523033291/job/162705077600). It had no runner and ran zero steps. The shared queue prevented concurrent requests but left browser work waiting for the same scarce pool even after native tests finished.

The [standard macOS 26 image](https://github.com/actions/runner-images/blob/main/images/macos/macos-26-arm64-Readme.md) provides a real Mobile Safari simulator. Use it only for the browser screenshots. Select an available non-Duo iPhone with iOS 26 or later. Each web build installs its own locked dependencies. Both use the PR capture script and retain all six screenshots per revision and the 75-minute timeout. Existing iPhone, iPad, Watch, widget and IPA workflows continue selecting Xcode 27.3 and matching SDKs. Native XCTest still checks the actual header while scrolling. Browser screenshots cannot prove native OS behavior. A busy GitHub service can still delay either pool.

The [iPhone failure](https://github.com/nasrinaiv0/movo/actions/runs/52523033313/job/162588154152) was a separate network problem fetching Capacitor and Cordova. Both original 8.6.0 archives matched their GitHub release SHA-256 values and the unchanged [iPhone run](https://github.com/nasrinaiv0/movo/actions/runs/52523033313/job/162667834105) passed. In unsigned product checks and the pinned dependency resolver, allow one identical retry after ten seconds only for temporary transport errors for these two artifacts. Reject a mismatched package, checksum, compile error, mixed diagnostic or second failure. Keep SwiftPM verification, signing, export and delivery unchanged.

### Verification and recovery

- Before the change the new queue tests found the Safari job reserved the native pool. The unsigned fixture stopped on the first connection error. Replayed both actual download messages and verified the same command ran again. Tested wrong archives, checksum failures and refusal to repeat archive or export.
- Passed 130 Node cases, 146 Python cases with three additional Mac-only skips, 19 wearable contract checks, Bash syntax and the GitHub workflow parser for five workflows. Exercised six positions per web revision, the combined twelve and invalid device selection against a local simulated command interface. Verify real screenshots, native tests and manual artifacts separately on GitHub.
- A simulated Apple API run checked four localizations over two pages, preserved the existing link, added three missing links and verified all four. Read-only mode sent no writes and a simulated custom agreement blocked the operation. The live listing requires separate verification on main.
- Revert this workflow change through review to return Safari to the Xcode 27 pool and remove the single download retry. No data or signing state needs reversal.

## Safari cleanup

29 December 2026 · Codex · [#545](https://github.com/nasrinaiv0/movo/pull/545). On c9a578a the [native iPhone and iPad checks](https://github.com/nasrinaiv0/movo/actions/runs/52599429060) and [Android test bundle](https://github.com/nasrinaiv0/movo/actions/runs/52599428967) passed. The [base Safari job](https://github.com/nasrinaiv0/movo/actions/runs/52599428986/job/162826134092) spent 55 minutes 28 seconds taking six screenshots and 10 minutes 32 seconds uploading them. GitHub reported the 75-minute limit during final cleanup. Verified the archive digest and inspected all six images. The script stopped the two HTTP servers but left the simulator running.

Keep the 75-minute limit on the capture step and allow 120 minutes for the job, including setup, shutdown, artifact upload and cleanup. Report the selected UDID before boot so Actions can always run the existing bounded shutdown command for that iPhone. Avoid recompressing PNGs. A failed capture, shutdown or missing artifact still fails the check. Neither the native release pool nor the signed jobs change.

The new workflow test failed before the cleanup step was added. All 131 Node and 146 Python cases passed with three additional Mac-only skips. Passed 19 wearable checks, Bash syntax and the GitHub workflow parser on five workflows. Simulated both sets of six shots, the combined twelve, device selection failure, a failed boot, the exact shutdown argument and refusal to shut down all devices. Verify both captures and both native families on the updated branch. Revert this follow-up through review to restore the shared 75-minute timeout and previous cleanup behavior.

## Capacitor archive dependency

29 December 2026 · Codex · [#545](https://github.com/nasrinaiv0/movo/pull/545). The [Phase 1 check on da9a284](https://github.com/nasrinaiv0/movo/actions/runs/52632167920/job/162873022800) passed its production audit and failed the full audit. Verified the downloaded audit digest. Six advisories applied to tar 8.1.0, including two high-severity findings. The lockfile contains a single copy used by the Capacitor CLI during development and packaging. The same two affected packages appeared on a fresh local audit and the repository's zero-advisory check rejected the report.

Updated only the existing tar override and corresponding lock entry to 8.1.12, the latest patch on the existing minor line. The registry integrity matched. In a clean install under Node 26.14.0 and npm 11.19.1, the full and production audits reported zero findings and all 18 security tests passed. Used Capacitor's own extractor on all five bundled templates and compared every file with system tar output. All matched. Rerun native sync and CI on the updated branch. No production dependency, policy exception or workflow permission changed.

If the override becomes incompatible, hold packaging and select a verified compatible patch through review. Rolling back the two package files alone restores the vulnerable version and blocks release.
