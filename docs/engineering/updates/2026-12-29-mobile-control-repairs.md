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

## Native iOS authentication and search

29 December 2026 · Codex · [#545](https://github.com/nasrinaiv0/movo/pull/545). The owner requested a native passcode option on the pictured protected profile, a separate Face ID action and the iOS search effect. The earlier [iPhone check](https://github.com/nasrinaiv0/movo/actions/runs/52465617920/job/162304769481) passed on eaf55db. The following changes require new hosted evidence.

- The Face ID or Touch ID button still uses the biometric-only policy. The new device passcode action requests Apple's device owner authentication. iOS may check biometrics first and controls passcode fallback, keypad, deletion and retry limits. Only the reason and a boolean result cross the authentication bridge. MOVO has no device passcode input or storage. iOS exposes this option separately even during biometric lockout. Updated the Face ID usage description and translated the new controls.
- This deliberately allows someone who knows the device passcode to open the **active** protected profile. The settings label discloses that choice. Account switching, removal and protection changes still require biometrics. MOVO's optional app PIN is independent. No new unlock method for Android or web. Failed, malformed, hidden and stale responses leave the profile locked.
- Phone search reuses the native guide material without taking a screenshot. The bridge receives bounds, radius, a generated ID and theme colors. The input, text, results, keyboard focus, tap targets and accessibility remain in WebKit. Suspends during animation, rotation, other modal surfaces and Reduce Transparency. The original field remains available on bridge refusal. Do not mount search while the app is locked.

### Checks and rollback

The new tests initially exposed missing native owner support and a missing search material. A separate regression reproduced a string-valued false response passing the previous truthiness check. Both policies now accept only boolean true. All 57 focused tests passed across eight suites. The offline layout harness uses fictional data with a test bridge to check control routing, cancellation and glass visibility. It cannot authenticate a real face or render UIKit. Verify a successful Face ID attempt, the iOS fallback, cancellation, biometric lockout, VoiceOver and Reduce Transparency on the signed build. Revert this follow-up and rebuild to remove the additional owner policy and restore the previous search field. No data migration or credential changes.

The first WebKit pass showed a shorter passcode control. Applying the existing secondary button class aligned both actions at 52px. Inspected 24 WebKit and Chromium fixtures across 320, 360, 430 and landscape 780px widths with light and dark themes. Verified live field focus, clear, bridge refusal on authentication, system effect cleanup and the settled fallback with Reduce Transparency. The 181 Node release tests and 193 Python checks passed with three additional Mac-only skips. The initial local production suite hit the 5s transaction paging timeout while builds ran concurrently. Repeat the suite independently and record final results in the PR. No timeout or test exclusions changed.
