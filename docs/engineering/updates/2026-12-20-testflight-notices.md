# Bind TestFlight license checks to the signed package

2026-12-20 · Codex · [#507](https://github.com/nasrinaiv0/movo/pull/507) · follows a0017dc

## Reproduction and change

The observed 1.0.20 hold happened at the public checklist. During follow-up testing of internal delivery, a separate fixture reproduced a notice mismatch. The repository copy of `public/third-party-notices.txt` includes Linux canvas packages. The generator follows the lockfile and installed optional packages, which differ on the signing Mac. The delivery runner starts with a clean checkout.

- `scripts/apple-release/release.py` compares the packaged notices with the generated notices on the signing Mac and records their SHA-256 in the existing build manifest. The delivery command checks the signed IPA digest from the producing job first, then checks the packaged notices against the recorded digest. The shared streaming hash also works with Python versions before 3.11. All static disclosures continue to match source bytes. Preserve the scope, code signing, entitlement, identity, security, privacy, export and original-only checks.
- `scripts/apple-release/check_targets.py` runs the same disclosure checks on both disposable unsigned Release products in the existing macOS jobs. `scripts/apple-release/test_release.py` covers two runners, different notices, incorrect and missing digests and a modified IPA. [The delivery guide](../../app-store/GITHUB_IPA_RELEASE.md#delivery-review) explains the build receipt.

## Validation and risk

The new fixture failed on the previous byte comparison, then passed with the producer's digest. Passed 103 Node tests across the release, readiness, rights, review and CI contracts, 33 local Python release tests and 12 wearable checks. Three Python tests need macOS. Ran the shared disclosure check on the actual local App Store web bundle with source privacy metadata. [Both simulators passed on 3f8c5b9](https://github.com/nasrinaiv0/movo/actions/runs/50603258280). Recheck hosted checks for the new head, including both compiled unsigned Release products.

No installation or rebuild in delivery, new workflow parameters, keys, private data, live Apple operations or changes to independent authorization. The earlier drafts [#493](https://github.com/nasrinaiv0/movo/pull/493) and [#504](https://github.com/nasrinaiv0/movo/pull/504) remain separate. Only a fresh authorized run on protected main can test real signing and Apple processing.

## Rollback

Revert this change as a unit and hold internal delivery until the generated notices match the delivery check. Keep the public store gates and original artifact checks.
