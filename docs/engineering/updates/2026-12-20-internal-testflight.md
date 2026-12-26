# Internal TestFlight delivery for both iPhone targets

2026-12-20 · Codex · [#507](https://github.com/nasrinaiv0/movo/pull/507) · base cf7a082

## Failure and scope

On [run 21](https://github.com/nasrinaiv0/movo/actions/runs/50598874352), the [build](https://github.com/nasrinaiv0/movo/actions/runs/50598874352/job/156129037244) signed, verified, validated and saved [1.0.20](https://github.com/nasrinaiv0/movo/actions/runs/50598874352/artifacts/17354813923). The reported IPA SHA-256 was `42bca7bb002ed30010ef42d934919c4661fa6b93b278512088b4301a342c5f76`. The [delivery job](https://github.com/nasrinaiv0/movo/actions/runs/50598874352/job/156131164476) stopped at the public release register before running the uploader. This repeated the failure for 1.0.19. The owner requested [TestFlight Internal Only](https://developer.apple.com/documentation/xcode/distributing-your-app-for-beta-testing-and-releases) with separate public review. This supersedes the earlier plan to hold every TestFlight run for public records.

## Changes

- In `.github/workflows/apple-app-store-release.yml` keep one workflow and two separate protected jobs. Both use the existing `apple-app-store-release` environment. The three target values, all nine secret and three variable references, opt-in default, first attempt, owner identity, main provenance, exact CI, signer and reuse-only rules remain. Watch-only testing stays unsigned. A normal signed download stays eligible for separately reviewed distribution.
- In `scripts/apple-release/{authorize,preflight,connect}.cjs`, `signing.py`, `release.py` and `summary.py` require a fresh owner dispatch, set Xcode's `testFlightInternalTestingOnly` at export and bind the downloaded IPA to the producing job, audience, checksum, source, attempt, build and target. Download by artifact ID. Check packaged disclosures and revalidate the original bytes with Apple. No rebuild or automatic invitation. Delivery success requires Apple transport confirmation.
- In `scripts/check-store-compliance.cjs` check the internal candidate and disclosures separately. Preserve existing public upload and submission validators. The optional `docs/store-compliance/build-records.json` notes the confirmed distribution choice. The generated manifest confirms an internal export only after the signing and inspection steps. No file supplies run authorization. The public review records still require evidence. Updated the README, Apple guides and store review instructions.

## Checks and risk review

The previous #507 revision a5131dc passed all five workflows including [iPhone and iPad](https://github.com/nasrinaiv0/movo/actions/runs/50589104415). New tests first reproduced the combined-only guard and missing audience flag. Ran all Apple release, iOS readiness, rights, store compliance, CI, review preparation, production readiness and icon suites. All 102 Node checks and 32 runnable Python tests passed. Three macOS tests require Xcode or system signing tools. The iOS source release check, 12 Watch checks and whitespace checks passed.

Reviewed failure paths separately. Synthetic fixtures reject a missing or false export flag, a different run, target swap, retry, invalid owner, modified checksum, changed policies, encryption overrides, arbitrary transport and a missing companion. Validation and delivery received the same file for both selections. Public evidence gaps still fail the public commands. Verified the environment and secret and variable reference sets against main.

The original artifact exceeded the connector transfer limit. GitHub's CLI returned 403 on the redirect. The original run evidence comes from GitHub job logs. The additional ZIP checks used local fixtures. No Apple credentials, accounts, production data, schemas, grants or live settings changed. No real delivery claimed.

## Rollback and remaining gates

Leave the upload box unchecked and revert this follow-up through a reviewed PR if needed. No environment migration or key rotation. Hosted checks, review and an authorized new main run remain. Check [internal audience and processing](https://developer.apple.com/help/app-store-connect/test-a-beta-version/add-internal-testers/) in App Store Connect. The vault's encryption classification and any export questions remain the owner's responsibility. A public release needs its own export, evidence and approval. Drafts #493 and #504 remain separate.
