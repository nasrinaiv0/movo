# Automatic Android version codes

18 December 2026 · Codex · `fix/android-auto-version-code-20261217`

## Download a test bundle

1. Open the [manual Android workflow](https://github.com/nasrinaiv0/movo/actions/workflows/google-play-release.yml) and choose `main`.
2. Leave all three text fields empty and Play signing off. Tap **Run Workflow**.
3. Open the successful run and download the `movo-test-only-v<code>-<run>` artifact within seven days. The disposable test key cannot update a Play installation or sign an upload for MOVO. Use APKs generated from the bundle for direct Android testing.

The form can stay empty. GitHub assigns the code when the run starts and shows it in the run title. For example, a fresh run numbered 211 would produce `MOVO test AAB v211`. GitHub counts pull request checks and failed runs too, so gaps are expected. A rerun keeps the original number. Start a fresh run for a new number. To choose a specific number, enter a whole decimal integer from 1 through 2100000000.

This replaces the required version field in [the previous manual test instructions](2026-12-17-manual-test-aab.md). [Test run 206](https://github.com/nasrinaiv0/movo/actions/runs/50109098787) succeeded with code 36. [Run 208](https://github.com/nasrinaiv0/movo/actions/runs/50185979578) stopped at source verification and [run 209](https://github.com/nasrinaiv0/movo/actions/runs/50186208292) stopped at the Google upload review. Both stops occurred before version validation.

## Play builds

- For a standard Play build, select Play signing and leave both SHA fields empty. A blank version uses the same run number rule. Check the exact number in the title before approval. If that number is already in use or below the verified minimum, start a fresh run with a higher unused code.
- Either SHA selects protected Play signing. Source-pinned and seasonal requests must supply the reserved version and matching reviewed main SHA. The Owner Console already sends those values. Seasonal requests also supply the approved artwork SHA-256.
- The [signed review and version history checks](2026-12-17-play-signed-history.md) still apply. Check uploads, drafts, retired tracks and outstanding reservations before approval and again before uploading. Test builds never reserve Play codes. There is no automatic publication or fallback from a failed Play build to test signing.

## Implementation and rollback

- `.github/workflows/google-play-release.yml` makes the string input optional. The title and both build paths resolve the same candidate with `inputs.version_code || github.run_number`. Pull request checks use the run number with the disposable key and retain no bundle. The protected job verifies a reserved code and the exact source for pinned builds before reading signing material.
- `scripts/app-icons/play-version-workflow.test.cjs` covers an empty form, matching title and job inputs, Play review, build history, reservations and overrides. `README.md` links the current instructions.
- No application data, API, database, permissions, credentials or store evidence changes. To roll back, restore the required string input, previous run title and previous test and Play bindings together with their tests and instructions. Retain all successful Play build records because the automatically selected codes remain part of the same history.

## Verification

- The old workflow failed the new optional-field regression. The revised workflow passed all 56 focused Node checks, seven Android toolchain tests and both Java 21 launcher suites.
- GitHub's workflow parser and expression evaluator checked the schema, 416 input and trigger combinations and four omitted-input cases. The test also exercised the actual validation script with 13 values, four source and reservation cases, shell syntax and ten simulated Play history checks.
- Independent review found no implementation blockers. The form now states that either SHA selects Play signing, and the README explains how to run without entering a version.
- The combined local build with [guide fixes #483](https://github.com/nasrinaiv0/movo/pull/483) passed type checking and all 2,461 application tests. The optimized build, bundled sign-in check, Android sync and ten post-sync launcher checks passed. The synced recording and web entry point matched the built files byte for byte.
- Hosted CI and the final merge status are tracked on the pull request. No manual dispatch, Play credential use, store upload or change to the outstanding store reviews was performed.

## Integration with current main

18 December 2026 · Codex · [PR #484](https://github.com/nasrinaiv0/movo/pull/484)

[Run 210](https://github.com/nasrinaiv0/movo/actions/runs/50189384930/job/154782459782) used 210 in the run title and in both the validation and Gradle environments. The release bundle passed strict verification with the disposable key. Neither the protected job nor the manual artifact upload ran. Replaying 35 GitHub build records locally with fictional additions showed that an automatic test code does not affect the Play build minimum and that reusing a successful Play code is rejected.

GitHub [cancelled the first iPhone job](https://github.com/nasrinaiv0/movo/actions/runs/50189384885/job/154782459875) because no hosted macOS runner acquired it. The iPad passed, but the combined job correctly failed. After [#483 merged](https://github.com/nasrinaiv0/movo/commit/24a1b0941cc5ac9f0ad0171eac7bca24bc9d276e), the integration retained both sets of entries in `docs/PR_PROGRESS.md` and kept the workflow and tests unchanged. Run the complete checks again on the new revision. No change to release gates or rollback.
