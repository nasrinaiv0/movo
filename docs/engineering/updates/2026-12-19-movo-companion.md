# MOVO 2.0 engineering record

## Isolate planning responses and add companion power and precision controls

Codex • Phase 1. src/companion introduces safe minor-unit simulation math and owner-scoped opt-in presentation settings. src/lib/usePlanning drops obsolete async results and masks changed scopes during render. Native plugins expose system power state without storing it. The application keeps its existing financial schema and purchase IDs. A/B/A, malformed preferences, date and precision checks passed in six suites. Local Node 26.14.0 baseline built with 549.42 kB initial gzip JS and 136.51 kB CSS. Headless Chromium with software rendering, one synthetic 412 × 890 Home trial, 120 requestAnimationFrame intervals, median 16.7 ms, p95 66.7 ms. This measures scheduling on a shared Linux host. No physical-device performance claims. The existing Three.js dependency allows a single lazy renderer without a second runtime. Keep current illustration fallbacks. Revert the source commit on the branch to roll back. Verify iOS/Android compilation, physical power transitions, full regression, release gates and independent approvals before rollout.
## Animate the Aries and Zodiac rigs with opt-in companion controls

Home and the existing picker opt into the shared Three.js scene. The rig uses named joints, two levels of detail, procedural fibers, seasonal wear, facial controls, gesture props, a tracked gaze and an independently moving scarf. The renderer consumes only sign, gesture, accent, costume and pointer values. Session and motion boundaries cancel rendering. The purchase moment follows successful verification. Confirmed saves and goals trigger contextual reactions. Default artwork is unchanged. Disable the 3D preference to return to the original rendering path.

Production webpack compilation on Linux passed. Local focused runs passed 143 tests, then 80 tests including lifecycle and first-gesture regressions, plus 6 worker tests. The latter runs overlap. In software-rendered Chromium the real picker changed name and accent, previewed a trophy and restored the stage after the reduced-motion and low-power checks. The 24-second 576-frame H.264 clip samples all twelve rigs. Blender 4.3 imported 11 actions on Aries and rendered a 360-sample poster with bilateral filtering. A phone GPU, memory, haptics, power, native build and release pass remain separate gates.
## Authorize Platinum account switching and isolate native sign-in state

The purchase API looks for expressly configured, verified production products and respects the earliest entitlement boundary. No product ID, price, permission to publish or paid flag was supplied. Gold gains five eligible plush selections. The switcher validates separate identities with Auth, uses a short-lived offline approval and does not persist a server roster. The existing vault atomically replaces an encrypted account set. Background refreshes are serialized with sign-in changes, and the retiring renderer is sealed before reload. Transaction review shows the masked login. Protected accounts have a foreground gate independent of the device PIN. Strong Android biometrics use the public platform API on Android 11 or later.

Focused overlapping suites passed 383 tests, 36 integration and selection tests and 191 app and lock tests. The local service transport passed 7 tests and TypeScript passed. Native storage, auth and billing were exercised with test doubles. Real store configuration, Supabase login, device unlock, rollback and switch testing remain open. See docs/MOVO_ACCOUNT_SWITCHING.md for rollout and rollback. Standard web login is unchanged. No production data, store settings or database schema changed.
## Connect protected profile slots to native authentication and billing

The previous commit recorded the engineering note only. This increment includes the actual native adapter, Android biometric gate, account switcher, profile verification route, protected session state, purchase edition checks, transaction owner labels and test fixtures. The same validation and rollout limits apply. Authentication remains native-only for secondary slots, and no unrelated subscription or production access is granted.

## Synchronize draft with PR 505

Main advanced to bf2b7e474ecabf823a06459a86ac9fce9a3df641. Both sets of progress entries are retained. Release scripts match upstream. No store or signed build was requested or started. Review diff and the per-commit documentation check verify this integration.

## Synchronize draft with PR 503

Main advanced to 364ebe8dc950eeaef1364fd9282ec50eedea8715. Both sets of progress entries are retained. Release scripts match upstream. No store or signed build was requested or started. Review diff and the per-commit documentation check verify this integration.
