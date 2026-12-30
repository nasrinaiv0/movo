# Match simulator failures to their own workflow attempt

30 December 2026 · Codex · [Branch](https://github.com/nasrinaiv0/movo/tree/fix/pin-failed-simulator-attempt-20261230) · [Parent release check](https://github.com/nasrinaiv0/movo/pull/549)

## Incident and reproduction

The [IPA request](https://github.com/nasrinaiv0/movo/actions/runs/52796166400/job/163421714109) read a failed iOS workflow at 17:03:14 UTC. Its log had no device details. GitHub's [third attempt](https://github.com/nasrinaiv0/movo/actions/runs/52786673344/attempts/3) also started at 17:03:14. Both devices in [attempt two](https://github.com/nasrinaiv0/movo/actions/runs/52786673344/attempts/2) had zero runners and zero steps. The [AAB request](https://github.com/nasrinaiv0/movo/actions/runs/52796063275/job/163421359037) had already identified both devices at 17:02:39, stayed pending through that retry and stopped later after the iPad received no runner again. Neither signed anything.

The two GitHub responses seen by the IPA request were not retained. A controlled reproduction returned the completed failure on the first API read and the new queued jobs on the second. The previous diagnostic relied on `filter=latest`, lost the failed jobs and reproduced the exact incomplete message for both platforms.

## Change and boundaries

In `scripts/check-movo-release-ci.cjs`, use [GitHub's per-attempt job list](https://docs.github.com/en/rest/actions/workflow-jobs#list-jobs-for-a-workflow-run-attempt) to diagnose a failed simulator run. Require the positive attempt number and matching job attempts before considering the existing three-poll window. Continue to read the latest jobs for success and require each successful job and its workflow to agree on the attempt number. The next poll rechecks all required workflow, SHA and environment evidence. No previous attempt can authorize signing.

No changes to retry limits, permissions, credentials, signing, store metadata, app, schema, user data or protected checks. A failed test, missing job data or changed main still blocks. This fix cannot assign a hosted Mac. Operators still have to follow the [unassigned runner instructions](../../store-compliance/OWNER_RELEASE.md).

## Verification and rollback

The eight new cases in `scripts/check-movo-release-ci.test.cjs` failed before their respective fixes. All 65 focused cases passed afterward. The wider run passed 235 Node and 76 Python tests with three Mac-only tests skipped on Linux. Tested both release checks offline with sanitized job results from the two [PR attempts](https://github.com/nasrinaiv0/movo/actions/runs/52770178078) and three [main attempts](https://github.com/nasrinaiv0/movo/actions/runs/52786673344). The first sequence reached successful jobs. The second blocked when the iPad had no runner. These fixtures exercise the checker only.

Check the new PR, production deployment and main jobs before another release. Revert this change through review to restore the earlier lookup. Confirm the outcome of prior signing and delivery before requesting any new store build.
