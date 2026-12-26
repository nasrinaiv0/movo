# Resolve MOVO's iPhone and Watch registrations

19 December 2026 · Codex · [Main a412f7e](https://github.com/nasrinaiv0/movo/commit/a412f7e7dea7e482624abaf04b179c9ee5630c7d) after [#497](https://github.com/nasrinaiv0/movo/pull/497).

## Observed failure

[Apple production #8](https://github.com/nasrinaiv0/movo/actions/runs/50472849196/job/155737639318) and [#9](https://github.com/nasrinaiv0/movo/actions/runs/50501787744/job/155826560777) passed the source, history, numbering and toolchain checks. Both stopped in `provision.cjs prepare` with “Verify the registered Apple identifier com.nasrinai.movo”. Neither reached certificate issuance, profile creation, archive, validation or upload. The message combined record count, identifier, prefix and resource ID checks. The private Apple responses were unavailable.

In an isolated reproduction, returning the Watch registration and the phone registration for the phone search produced the identical failure. The previous code required exactly one search result before matching the identifier. A successful App Store Connect history check establishes access to the store record only. The live cause still requires confirmation on an authorized run.

## Correction and safeguards

- In `scripts/apple-release/provision.cjs`, request the identifier, platform and App ID prefix explicitly. Checked these field names, platform values and page limit against [Apple's App Store Connect OpenAPI specification](https://developer.apple.com/sample-code/app-store-connect/app-store-connect-openapi-specification.zip), version 4.6.1. Use the existing paginated reader and count exact identifier matches across all pages. Require a single iOS or universal registration per target, with the configured team prefix, the correct resource type, safe IDs and distinct phone and Watch resources. Stop before issuance if either fails.
- The GitHub summary includes a fixed diagnostic with the public target when relevant. The [owner guide](../../app-store/GITHUB_IPA_RELEASE.md#troubleshooting-and-rollback) explains what to check. No Apple account values, raw API errors or signing material are added to the report.
- No new Apple permissions, secrets, workflow inputs, account changes, automatic retries or bypasses. Existing certificate authorization, profiles, app entitlements, proof of signing, delivery approval and privacy checks still apply. No app, backend, user data, Google Play or database changes.

## Verification and rollout

Added synthetic tests in `scripts/apple-release/automatic.test.cjs` for paginated and reordered results, misleading siblings, absent and duplicate registrations, a missing or different prefix, an incompatible platform, malformed or shared resource IDs, and profile association. An isolated CLI test checks that a wrong Watch prefix stops before any issuance request and reports the problem without private data.

Local verification passed 79 Apple release checks, 14 Python packaging tests, 12 wearable checks, five workflow lints, typecheck and 2,515 application tests. The original-only App Store web build, bundled cloud check, iOS sync, source and asset checks and temporary Xcode project preparation passed. The old code failed the mixed response fixture. The new code resolved both exact targets. No real signing identity was used.

Review hosted checks on the PR. After authorized merge, verify the new main and https://movo.nasrinai.com. A fresh, separately approved **Build Apple Production IPA** run is needed to confirm Apple's inventory and produce an IPA. Do not repeat a prior attempt or change identifiers to force a match. Hold on an account mismatch. Roll back the helper, tests and guide together through a reviewed revert. Reverting code does not reverse any later Apple portal operations. [Draft #493](https://github.com/nasrinaiv0/movo/pull/493) remains independent.
