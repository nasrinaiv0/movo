# MOVO reliability and visual audit

November 28, 2026. Contributor: Codex. Baseline `a9688176401aef0fbb3495241f4e7201b0e86c57`. The draft pull request covers the recovery notice and the billing, voice, scheduled-date, and account-isolation fixes below. The checkout had separate package changes that are outside this pull request.

## Implementation

- **Android billing and plans.** Plan & Usage can retry Play price loading and buy only a selected live quote. Plan Offer also retries when Play returns a partial catalog. Android billing bridge calls wait for one another. Independent review found that the former Capgo release ignored subscription offer tokens and could leave an immediate launch failure unresolved. The integrity-pinned 8.10.0 npm artifact matches an explicit token and rejects unavailable tokens and failed launches. Android restore verifies current purchases against the signed-in account and can continue when a different owner’s receipt is rejected. Checkout checks that the same MOVO owner is still active before opening the store and when submitting their receipt. The public Google readiness endpoint returned HTTP 200 and `enabled: true` during this audit. That endpoint reports configuration readiness. Play Console offer eligibility, test purchase, restoration, upgrade, renewal, and refund require store-installed acceptance.
- **Voice.** Android read-aloud uses an installed offline system voice through a small Capacitor bridge. Playback can be canceled and is stopped on pause. Dictation can still record for explicit Stop when Web Audio fails to supply a meter. Capture continues to require the existing plan, sign-in, and consent. Late audio callbacks are discarded after playback stops, and the final transcript stays in the composer for review.
- **Finance.** Scheduled logging, skipping, and native notification dates share a calendar helper. Leap-day yearly schedules advance to February 28 in a shorter year. Cached finance reads discard results after an account transition, including a sign-out followed by sign-in to the same account.
- **Recovery notice.** The device preference recovery message uses an opaque monochrome dialog with the shared close control and keyboard handling. Dismissal lasts until the app reloads. The recovery marker and original snapshots remain available to the existing recovery flow. The notice does not show during setup, App Lock, or a higher-priority App sheet.
- **Post-sign-in splash.** Session recovery uses the MOVO mark, full product name, and shared startup splash styling. The accessible loading status and session-recovery timing remain in place.
- **Verification portability.** Source assertions handle Windows line endings. The legal generator retains the checked-out newline format. The Windows server fixture uses directory junctions to test the same realpath boundary without administrative symlink privileges.

## Visual findings for review

Headless Chromium ran against the local production bundle with synthetic guest state and external requests blocked. The audit covered a walk through Home, Wallet, Transactions, Menu, Settings, Plan & Usage, Upgrade MOVO, the subscription tracker/catalog, and NasrinAI. It measured 27 screen and dialog states, including phone, tablet, desktop, light, dark, and reduced-motion samples. The tool recorded zero page exceptions in that run.

| Surface | Observation |
| --- | --- |
| Home, Wallet, Transactions, Menu | The main pages fit 320, 390, 768, and 1280 CSS pixels. Header utilities measured 40 × 44 px while the separate Plus measured 45 × 45 px. Home and Wallet balance visibility targets measured 22 × 22 and 20 × 20 px. Header insets vary by screen and width. |
| Tablet navigation | At 768 px the 76 px rail breaks “Transactions” and “Add transaction” mid-word in English. The desktop sidebar accommodates the same labels. |
| Plans and Plan & Usage | At 320 px, the plan tiles truncate the price and cadence and Plan & Usage truncates the device mode. Monthly and Annual controls were 32 px tall and the upgrade dialog’s Restore and Manage links were 36 px tall. The close controls measured 44 px. |
| Transaction editor and chat | At 320 px the transaction editor’s receipt action starts below the visible content behind the sticky Save region. Several category controls measured 40 px tall. At 390 px the NasrinAI shortcut row uses 30 px controls and shows a clipped next item in the horizontal rail. |
| Subscription tracker | The 320 px page and catalog fit. Its 45 px Add control and 44 px catalog close control were available in the guest flow. |
| Motion and performance | The sampled Reduce Motion states had no animation above 1 ms or running on a loop. Normal motion on the annual plan screen included looping Aries movement and confetti alongside staged content entrances. The strict build produced about 466 kB gzip initial JS and 112 kB gzip initial CSS. One desktop Chromium sample recorded 69–135 ms main-thread tasks across startup and lazy interactions. Low-end and native profiling is still needed. |

The two requested UI changes are the recovery dialog and the post-sign-in splash. Other visual findings are review items. Follow-up across supported locales, native text scaling and screen readers, physical Android microphone/TTS, and signed Play billing remains open. Cross-device schedule replay and changing between separately configured Play subscription products need a dedicated transaction and lifecycle test with the store and database.

## Validation and rollback

Use the regular Node 26 production build, source tests and exact PR-head checks. The browser run used synthetic state. It did not post a payment, upload a recording, change production configuration or touch customer records. Review the draft and complete Android native compilation and store-installed acceptance before release. Reverting the pull request restores the previous UI and client behavior. No migration or data rewrite is required.
