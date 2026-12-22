# TestFlight upload confirmation on Xcode 27.2

Claude, 2026-12-22. Branch `fix/apple-upload-confirmation-20261222`, from `main` at `147a6d5f`.

## What happened

[Run 51062575449](https://github.com/nasrinaiv0/movo/actions/runs/51062575449) built and signed 1.0 (1.0.26). In the delivery job Apple's validation passed. The upload then ended with "failed or unconfirmed" and no Apple code.

## What is known

- This was the first delivery with Xcode 27.2. The last one that worked, 1.0.25 in [run 50674368336](https://github.com/nasrinaiv0/movo/actions/runs/50674368336), used Xcode 26.6. The upload code did not change between them.
- The upload check failed on any `ERROR:` text, even beside exit 0 and `UPLOAD SUCCEEDED`.
- Several projects report that the upload tool in Xcode 27.2 logs an error about a missing `CDUploaderStateInfoResumeFilePath` file and then uploads normally, for example [fastlane #30586](https://github.com/fastlane/fastlane/issues/30586). These were read as search summaries, not in full.

## What is not known

The tool's output is private and was not kept, so this cause is **likely, not proven**. The old message covered four cases: a non-zero exit, a tool that did not finish, a reported error, and a missing confirmation. Only App Store Connect can show whether Apple has 1.0.26.

## Change

- `scripts/apple-release/connect.cjs` sets aside that one line. An upload still needs exit 0, Apple's success message and no other error. A line that also carries an Apple code, a second error or a failure banner is not set aside.
- Any other failure names the check that stopped it, with a numeric Apple code and a suggested check when there is one. Tool output is still never printed.
- Validation, the build history checks, signing, permissions and the workflow are unchanged.

## Evidence

The new test failed before the change on an accepted upload and passes after it. It covers 5 accepted and 9 rejected outputs, and checks that no private text reaches a message. The Apple release and store tests pass locally. No Mac, Apple account or upload was used. The next real delivery is the first proof.

## Rollback

Revert the commit. No data, credential or store record changes.
