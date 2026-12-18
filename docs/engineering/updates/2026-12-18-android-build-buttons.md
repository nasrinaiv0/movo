# Android builds from GitHub Actions · 2026-12-18

Codex · fix/one-tap-android-bundles from 3b2227d2a6331f584df6aa509d69b966c2f727c2

## Using the workflows after merge

Select main and tap Run workflow. GitHub supplies the branch control. Neither standard build declares manual inputs.

- [Build Test AAB](https://github.com/nasrinaiv0/movo/actions/workflows/android-test-aab.yml) uses a disposable signing key. Only a manual main run retains the test bundle. PR jobs validate the bundle and discard it.
- [Build Google Play AAB](https://github.com/nasrinaiv0/movo/actions/workflows/google-play-release.yml) explicitly requests protected signing. Download the signed bundle only after all gates pass. Uploading to Play Console is a separate action.

Each workflow uses its own run number. The official build keeps the existing Play sequence and checks the checkout against the dispatch SHA. Current main and its merged PR, required CI, protected environment, store evidence, version history, Android configuration, AAB structure and signature checks still apply. A run number below or equal to a previously used or reserved code is rejected. Investigate the history before retrying.

## Why the prior runs stopped

[214](https://github.com/nasrinaiv0/movo/actions/runs/50213106115) and [215](https://github.com/nasrinaiv0/movo/actions/runs/50213233878) were manual workflow dispatches. Both stopped at the release environment check before version verification or signing. GitHub returned administrator bypass enabled and no deployment branch policy for google-play-release. In [Settings → Environments](https://github.com/nasrinaiv0/movo/settings/environments), select google-play-release, disallow administrator bypass and choose Selected branches and tags with exactly one branch named main and no tags. If reviewers are configured, prevent self-review. Keep signed evidence requirements. The connected developer account lacks admin rights.

## Implementation and review

The previous shared dispatch displayed optional parameters even for a test build. In .github/workflows, android-test-aab.yml owns the PR and disposable paths. google-play-release.yml owns the single protected signing job. android-seasonal.yml is the Owner Console adapter for pinned artwork, code and source. api/lib/branding-dispatch.js targets the adapter. Update any external callers of the old combined form. In particular the old Play workflow path now requests official signing. Deploy the updated owner handler before using seasonal builds. Keep release credentials in the protected environment.

scripts/app-icons/play-version-preflight.cjs checks both official histories including low run numbers in the new seasonal workflow, excluding disposable builds. scripts/check-movo-release-ci.cjs reports the required settings. No financial, native UI or database changes. README.md and docs/PR_PROGRESS.md record the new paths.

Six workflow regressions failed against the old implementation. On Node 26, node --test scripts/app-icons/{play-version,play-version-workflow,branding-dispatch}.test.cjs scripts/check-{movo-release-ci,store-compliance}.test.cjs scripts/validate-android-auth-config.test.cjs passed 69 tests. The preinstall subset also passed 40 without injected modules. python3 scripts/test_android_bundle.py passed three. actionlint 1.7.7 passed all three workflow files. Local checks used fictional inputs and existing js-yaml. No production key was used. Manual dispatch acceptance needs the default branch and separate authorization for real signing.

## Rollback

Stop new dispatches. Revert the workflow split, preflight and owner routing together through a reviewed PR. If seasonal releases succeeded, carry their highest code into the independently verified version floor before restoring the old history reader. Never reuse a reserved code or waive release checks.
