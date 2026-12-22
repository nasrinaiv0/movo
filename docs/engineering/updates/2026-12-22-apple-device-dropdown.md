# Device choices in Build Apple Production IPA

Claude, 2026-12-22. Branch `feat/apple-device-dropdown-20261222`. The owner asked for iPhone, iPad, Watch, Duo and their combinations.

## The list

| Choice | Result |
| --- | --- |
| iPhone + iPad + Duo + Apple Watch (default) | Signed IPA. Was "iPhone + Apple Watch" |
| iPhone + iPad + Duo | Signed IPA without the Watch app. Was "iPhone only" |
| iPhone + iPad + Duo + Apple Watch (test only) | All simulator tests |
| iPhone, iPad or Duo (test only) | The simulator tests for that device |
| Apple Watch (test only) | The Watch build check. Was "Apple Watch only" |

## Why there is no signed build for one device

The project builds one app for iPhone and iPad (`TARGETED_DEVICE_FAMILY = "1,2"`), and iPhone Duo runs the iPhone app. A signed "iPad only" or "Duo only" choice would produce the same file under a misleading name.

## Change

- `.github/workflows/apple-app-store-release.yml`: the list, a `device-test` job, and a separate queue so a test does not hold up a release. Test choices refuse the upload box.
- `.github/workflows/ios-build.yml`: can be called with a list of devices. Pull request and main runs are the same. A called run has its own queue, so it cannot displace the check of a main commit.
- `scripts/apple-release/*`: the two signed names. An IPA's `manifest.json` records the new name in `buildTarget`. IPAs from earlier runs are not affected, because delivery only accepts the IPA of its own run.

Signing, permissions, credentials, history checks and the upload gate are unchanged. Device tests receive no secrets.

## Evidence

152 Node, 39 Python and 8 toolchain checks pass locally (3 Python checks need a Mac). A new test evaluates the workflow's own conditions for every choice, with and without the upload box, and checks that exactly one kind of job starts. Another checks that the called test asks for no more permission than its caller has, because GitHub would otherwise refuse every release run. actionlint 1.7.7 reports nothing beyond the custom `xcode-27` runner name.

## Limits

- The list appears only after this reaches `main`, and no run has used it yet.
- **Duo (test only)** will fail on `main` until #504 is merged. The simulator runs closed, and the Duo test on `main` still expects an open one. #504 corrects that test and adds the closed layout.

## Rollback

Revert the commit. The signed choices return to their old names.
