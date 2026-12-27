# Isolate checkout configuration tests

27 December 2026 · Codex · fix/isolate-billing-readiness · base e5b7f841

Vercel production build dpl_8fxvUDRn4it15wAdVyKeKeXkYweX failed one of 3,478 tests. The negative checkout test inherited the build environment and received true when it expected false. Reproduced the failure with the existing fictional billing fixture supplied to the test runner.

In src/lib/billingReadiness.test.js use a temporary environment per case and restore it in finally. Cover missing infrastructure, an empty Apple key ID, complete settings and a disabled switch. No changes to runtime checks, credentials, signing, user data or purchase flows. No UI change.

Eight readiness tests passed under the populated fictional environment. All 59 tests across readiness, purchase verification and native purchases passed locally. Hosted checks and review pending. After authorized merge and deployment recheck both endpoints and verify sandbox transactions separately. Revert through review to restore the former test, which can break configured builds.
