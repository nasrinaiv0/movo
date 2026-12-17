# Manual Apple distribution from GitHub

2026-12-16 · Codex · `feat/github-ios-signed-ipa` · main baseline `76f94a970f1ec745b360322290e6c398eb096c45`

## Implementation

The owner requested a main-only manual IPA with optional TestFlight delivery. The new `.github/workflows/apple-app-store-release.yml` uses a protected Apple environment, pinned tools and a single opt-in input. `scripts/check-movo-release-ci.cjs` and its tests reuse MOVO's existing protected-environment and exact-commit CI checks, retaining the default preview policy. The Apple path also verifies a merged PR. The clean source fingerprint and independent signature precede npm and generated files.

In `scripts/apple-release/`, preflight aggregates both evidence registers. The project helper creates a disposable copy of the real App scheme, assigns distinct manual signing settings to App and MOVOWatch, reuses the verified opaque icon for the missing watchOS catalog, and keeps the companion embedded. The source project and simulator-only MOVOVisualAcceptance are unchanged. The locked CLI regenerates the App Attest plugin dependency during sync. SwiftPM is pinned to Capacitor 8.6.0 revision `e9e932f7748d3b948bc47f5791c761ac5221ec6a`.

The signing helper installs one identity into a disposable keychain and checks both profiles. The release helper verifies the exported device bundles, leaf identities, entitlements, privacy manifests and web bytes before generating the checksum and manifest. The Connect helper reserves distinct run/attempt suffixes, checks builds and pending deliveries twice for online runs and requires affirmative Apple tool results. The run summary records delivery separately from the immutable IPA. The Phase 1 workflow runs the new secret-free tests. [Owner instructions](../../app-store/GITHUB_IPA_RELEASE.md) are linked from [iOS documentation](../../IOS_APP.md).

## Validation

- Linux with Node 26.14.0 and npm 11.19.1. Locked install, production and full audits (zero findings), advisory guard, typecheck and 2,387 Jest tests across 331 suites passed. Repeated from a separate clone with the workflow commands.
- Actionlint 1.7.12, YAML and embedded Bash syntax, 69 focused Node tests, 14 Python release tests, 60 iOS smoke orchestration tests, 5 toolchain tests, 5 bundle tests, 2 diagnostics tests, wearable checks, readiness and metadata lint passed. The release tests use synthetic inputs and mocked operating-system and Apple responses. A sandbox subprocess restriction required rerunning Node with local subprocess access. A mock exposed inconsistent GitHub request construction and the final verifier uses the shared reader.
- Original-only App Store build, bundled connection, Capacitor sync, release project generation and comparison of 52 generated web entries passed. Both pinned Swift binary archive checksums and device privacy manifests matched the upstream pins and locked package. No application UI changed. No signed archive, device screenshot or live store result is claimed.
- Actual clean-source Apple upload gate held on missing candidate and all 11 common/Apple pre-upload reviews. The real asset upload gate held on the four pending pre-upload rights reviews. No evidence, status, billing or deployment flags changed. Signed-device, live backend and purchase evidence stay separate.

## Security, acceptance and rollback

The environment requires a separate reviewer and main-only policy. Secrets are step-scoped. Raw logs, private keys and temporary archives are excluded from artifacts. Readers of this public repository can download retained artifacts, including required embedded provisioning profiles. No schema, data, auth, Android release or unsigned iOS workflow change. No release dispatched. Require independent code and evidence review, exact-head CI, environment setup, genuine macOS signing, verified download, Apple processing and signed device acceptance. Revert the implementation commit as a unit to remove this workflow and its tests. Disable dispatch first if necessary and have the owner remove unused environment credentials separately.
