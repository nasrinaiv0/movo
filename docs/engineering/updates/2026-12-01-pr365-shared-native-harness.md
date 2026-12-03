# Shared native acceptance harness

## 2026-12-01 — PR #365 shared native acceptance harness (before commit)

Baseline b382ef2460317592b489848cd94e65ab993eb632; controlled rerun 46488984879: stale SpringBoard Open in MOVO prompt interrupted Skip at 150s, onboarding deadline expired and guest navigation did not become ready. Reuse the exact Swift test blob cd9e0e7a5be0897014f6d417caa5731632ec18b5 from PR #348 e6b6a04b9dbd164cdade6f9516d854abb282c2cb, whose actual iPhone 17 and iPad A16 acceptance passed in run 46537558339, artifacts 15436880078 and 15437901553. Scope limited to test orchestration: explicitly cancel only the stale smoke URL prompt, poll visible and enabled real controls, restore Back visibility and assert return to Settings, wait for interactive content on deep-link relaunch. Keep actual guest setup/consent, financial-record sign-in, Platinum entitlement and no-Log assertions; retain real screenshots and failure diagnostics. No product business logic, payout, signing, production flags or release gates changed. This is a proven harness improvement, not evidence that this branch has passed. Fresh exact-head CI and independent review required.

Also reused the bundle provenance verifier and its five regression tests.
