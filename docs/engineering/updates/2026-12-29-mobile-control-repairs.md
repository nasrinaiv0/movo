# Identity verification, transaction search and Profile

29 December 2026 · Codex · [#545](https://github.com/nasrinaiv0/movo/pull/545) · based on [3245eb1](https://github.com/nasrinaiv0/movo/commit/3245eb18aa972938f7d1239a5ae343ede7e4b63a)

## Evidence before packaging

The [iPhone](https://github.com/nasrinaiv0/movo/actions/runs/52452761586/job/162266674966) completed ten tests with zero failures. The screenshot showed the required Platinum offer after a cold payment link. GitHub cancelled iPad with no runner and no steps. The [iPad retry](https://github.com/nasrinaiv0/movo/actions/runs/52452761586/job/162288296604) and aggregate succeeded on that revision. The [AAB](https://github.com/nasrinaiv0/movo/actions/runs/52452761751) passed disposable signing and validation.

The owner then reported three mobile screens. In the original React components, a 26px search button shared a minimum height rule with full iOS controls. Its circle stretched. On Android the hit target measured 26×26. The Profile switch row had no horizontal padding. The camera area of an Edit profile button actually switched accounts. Missing names exposed the prefix of the sign-in email, including private relay addresses. Cancelling a biometric prompt gave no status.

## Changes and review

- ProfileGate names Face ID or Touch ID when the native bridge reports it, with a generic verification action for Android. It shows a heading, purpose, progress, retry feedback and separate confirmed logout. It drops a late result when the owner changes or the gate unmounts. No automatic login, account details, extra authentication fallback or persistence. The native authentication policy and protected owner and visibility checks are unchanged. Updated the shared profile translations.
- SearchOverlay gives the clear button a separate 48px hit area and centers a 23px disc inside. Keep keyboard focus in the field after clearing. Keep Back, Cancel, recent results and focus restoration.
- Profile gives switching and editing distinct controls, aligns both rows, retains photo editing and masks the address. The shared display-name helper prefers the chosen or provider name, excluding matching addresses and private relay aliases. With neither, use the existing localized guest greeting. Sign-in, saved identity and the account identifier remain unchanged.

## Validation

Regression tests first exposed the lost feedback, stale verification, mixed actions, nested search control and unsafe name fallback. All 32 tests across seven focused suites passed, including sign-out, a duplicate tap, callbacks after unmount, native payment delivery, email privacy and existing profile protection. Used an isolated Webpack fixture of the actual app components with fictional data, the iOS CSS class in Playwright WebKit and the Android layout in Chromium. Inspected screenshots and measured geometry including narrow phones, landscape and a long name. The test browsers exercise the rendered UI. Verify real biometric prompts on signed hardware.

## Release and rollback

Repeat hosted checks on the new branch head and the exact merge revision. The owner requested the production IPA be uploaded to App Store Connect and the signed Android AAB be downloadable from GitHub. No Play upload, App Review submission or public rollout. No customer data, credentials, database or environment changes. Revert the UI commit with its tests and translations to restore the prior controls. That also restores the previous email fallback. The [release scheduling and link fixes](2026-12-29-mobile-release-runners.md) are independent.
