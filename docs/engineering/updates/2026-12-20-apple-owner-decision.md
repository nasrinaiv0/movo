# Completed iOS owner decisions

2026-12-20 · Codex · [#507](https://github.com/nasrinaiv0/movo/pull/507) · follows 3f8c5b9

The MOVO project owner confirmed that all seven areas are complete and asked for the JSON to reflect that decision. Codex recorded the confirmation with the public role, date and [build 1.0.20](https://github.com/nasrinaiv0/movo/actions/runs/50598874352). The approval belongs to the owner. It cannot authorize a later candidate, signing, a merge, an upload or a submission.

## Files and evidence

- `docs/store-compliance/evidence.json` and `docs/app-store/submission-evidence.json` record the owner scope for the 12 applicable candidate topics and five Apple topics. The historical source fingerprint was calculated from cf7a082, the commit checked out in the signed build. The IPA digest comes from that run. The [owner record](../../store-compliance/evidence/apple-owner-1-0-20.md) and [Apple summary](../../app-store/evidence/owner-1-0-20.md) document the limits of the public evidence.
- `docs/store-compliance/build-records.json` records both optional Apple notes. The store README and iPhone guide explain the states. The Android and Google rows are unchanged. The [earlier packet](https://github.com/nasrinaiv0/movo/pull/493) predates this build. No decisions were copied from it or [#504](https://github.com/nasrinaiv0/movo/pull/504).
- `scripts/prepare-store-review.cjs` displays the historical decision and source match separately. `scripts/check-store-compliance.cjs` and `scripts/check-app-store-rights.cjs` keep owner-only records out of public release eligibility, even after a status-only edit. Each has corresponding regression coverage.

## Checks and limits

The report test first failed because the summary omitted the owner decision. All 103 Node checks for release, iOS readiness, rights, store compliance, CI, preparation, diagnostics and app icons then passed. Python passed 32 release tests locally, with three macOS tests reserved for hosted iOS. Checked all seven statuses and both optional notes, verified all referenced hashes and exercised both matching and changed sources. Tamper, scope, wrong-candidate and fresh-draft cases retain the public checks. Recheck hosted CI on the pushed commit.

No customer, financial, credential or private reviewer data is included. No external approval, export classification, device transcript or transaction result was generated. The Apple workflow, environment and protections are unchanged by this follow-up. A fresh owner-authorized main run remains necessary for internal testing.

## Rollback

Revert this record and reporting change together if it misstates the decision. Keep the independent internal-only export in #507 and the source logs. A corrected approval needs its own dated reference and hashes.
