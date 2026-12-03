# 2026-11-29 — Correct branded post-sign-in loading screen

Contributor: ChatGPT. Parent: `a9688176401aef0fbb3495241f4e7201b0e86c57`. Owner explicitly authorized an isolated draft PR for this bug, superseding the earlier #347-only instruction for this narrow scope; #347 is closed. Open drafts at preflight: #348 (frozen, 76b4533675d08132cb6b4033fea97475508ee841), #349 (7ec27f7af698dbd0d25f174104867481ca5922ab), #350 (1c0cab6d20a1d2288d1a71f9c3380f9e7fb0c533); all remain untouched.

## Change
The auth readiness fallback displayed a lowercase m rather than the existing MOVO wallet splash. Reuse MovoMark; share the original HTML splash CSS between startup and React session loading. Keep the accessible localized readiness message, resolved appearance and reduced-motion override. No auth, sync, entitlement, accounting, timing, dependency, native signing, or legal changes. Existing cold-start fade remains unchanged.

## Pre-commit evidence
- Prepared Python transformation tests: 3/3 pass.
- Isolated Chromium markup/CSS harness: baseline lacks branded status SVG; candidate cold/session logo and text geometry match at 390x844, 320x568, 768x1024 and 844x390 in light and dark, reduced motion disables animation and normal motion retains mv-d. Inspected actual component-level screenshot. This harness is not a complete React app or device test.
- Exact GitHub source anchors validated; App.js differs only in the not-ready render branch.
- Added assertions to existing AppSignIn test for canonical SVG, wordmark, tagline, no legacy placeholder, no navigation while loading and disappearance after readiness. Jest red/green, full locked suite/typecheck/build and native acceptance remain unverified locally: isolated environment lacks GitHub DNS and Node 26 dependencies. Existing CI must run and be inspected. No gate waived.
- Independent Claude review is required: confirm app-level CSS cascade, font scaling/safe areas, light/dark, accessibility, reduced-motion, handoff timing, absence of owner-data leaks, and no regression in OTP/OAuth, offline/online, token refresh or owner switching. Do not approve until exact-head evidence is available.

No merge, remote migrations, paid provisioning, flag changes, signing credentials, production deployment or store submission authorized. Draft only. No new Vercel sandbox provisioned.
