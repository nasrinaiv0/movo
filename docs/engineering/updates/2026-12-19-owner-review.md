# Solo-owner store review · 19 December 2026

Codex · [feat/solo-owner-review-20261219](https://github.com/nasrinaiv0/movo/tree/feat/solo-owner-review-20261219) from [#494 on main](https://github.com/nasrinaiv0/movo/commit/16ef651c72d52722460cec3ff95c51aea70e5f1e).

## Decision and scope

The sole owner explicitly authorized replacing MOVO's mandatory independent store compliance reviewer with a human owner option. The permission covers this governance change. Merge, key setup, actual attestations, production signing, deployment, activation and store delivery remain separate. No evidence or signature has been supplied by this change. [Play run 224](https://github.com/nasrinaiv0/movo/actions/runs/50415047023) stopped at review inputs. [Readiness](https://github.com/nasrinaiv0/movo/actions/runs/50415468662) also found a Play fingerprint mismatch. Selecting an owner cannot resolve an incorrect upload identity.

## Implementation and security review

- In scripts/check-store-compliance.cjs and scripts/store-compliance-attestation.cjs, schema 2 selects ownerReview, exact reviewer nasrinaiv0 and MOVO_OWNER_REVIEW_PUBLIC_KEY. Schema 1 still requires independentReview and MOVO_COMPLIANCE_REVIEW_PUBLIC_KEY. Each signature authenticates the exact register including the role, review references, optional Play history and candidate. Changing a name cannot grant authority. Reject conflicting roles, identical configured keys, missing or invalid keys and signatures. Never try another key after failure.
- Updated the Apple, Play and readiness workflows under .github/workflows, the Apple and Play preflights, store-settings, prepare-store-review and production-readiness. Play checks key presence before CI and validates the signature before exporting version history. Existing protected settings, version reservations, exact main checks, distinct dispatch approval fallback, signing, artifact checks and Apple rights gates stay in place. No environment edits. The solo route uses fresh signed history when no provider is configured. Other signed paths must receive the appropriate public key in their own protected scope.
- Updated docs/store-compliance, docs/app-store/GITHUB_IPA_RELEASE.md, README.md and AGENTS.md. The new pending register preserves all 18 records with no reviewed claims. The offline signer in tools/reviewer/index.html shows the role before confirmation and pins the revised script with CSP. It sends no key material to CI. No application, financial, database, API or migration changes.
- Losing a second pair of eyes increases the risk of error. A person controlling both the protected environment and the signing key can misrepresent facts. Require actual redacted evidence, a separate private custody log and verified offline signer. Keep originals private. Guard the GitHub account, protected main, environment settings and changes to verification code. Treat a change of owner or uncertain custody as a stop condition. The verifier can establish possession of a registered key and file integrity. It cannot establish truth, legal rights or store acceptance. Retain separately required legal, vendor, GitHub and engineering reviews.

## Local validation

- 151 Node tests passed for store review, iPhone signer, worksheets, readiness, CI, moderation, Apple, Android configuration, Play history, release evidence and serving. Temporary keys and Git repositories only. Tested both schemas, wrong role and key, tampering, stale history, a changed candidate and missing records. No approval or output from a failed verification.
- 14 Apple and five Play Python tests passed. JDK disposable AAB checks accepted the valid sample and rejected unsigned, wrong-signer, missing-pin, added-entry and tampered samples. Actionlint passed for the three changed workflows and Phase 1.
- Inspected a 375 × 812 Chromium rendering on loopback. Verified an offline disposable backup, restore, role display, unchecked confirmation refusal, test signature and reconnect lock. Moved the digest below its label and repeated the check. No physical device, real key, hosted signer, production bundle or store delivery tested. Hosted PR checks remain required.

## Outstanding and rollback

[Draft #493](https://github.com/nasrinaiv0/movo/pull/493) remains separate. Reconcile its evidence against a new candidate after merge. Never relabel old reviews or reuse old signatures. Check the Play upload fingerprint without resetting any key, confirm current Play history, finish Apple rights and validate live support. Public support still returned HTTP 404 on 19 December. Deployment requires separate permission. Use the [owner checklist](../../store-compliance/OWNER_RELEASE.md).

To roll back, hold both builds and revert this change via a reviewed PR. Preserve audit history privately. Restore the independent register format, verify its protected public key with the independent custodian and obtain a fresh signature for the resulting candidate. Handle any suspension or removal of owner key access separately with explicit authorization. Repeat all readiness checks.

## Signed production downloads · 19 December 2026

The owner clarified the intended sequence after febd86f. Merge an approved release PR, run either production workflow on main, download the signed binary and deliver it separately. No simulator or test package can substitute for either signed artifact.

Codex removed the required Apple build number from apple-app-store-release.yml. scripts/apple-release/connect.cjs reads existing builds and pending uploads for the marketing version. preflight.cjs selects a valid dotted counter above that maximum with a run-based minimum and checks up to 50 normalized artifact names. Only a confirmed collision advances the counter. Missing API data, exhausted numbering or ambiguous history stops the job. The GitHub token and Apple key stay in separate steps. The chosen number passes directly to signing, validation and any separately approved TestFlight job. Concurrent external uploads remain possible. Validation and delivery recheck the Apple history and fail on a duplicate.

Updated google-play-release.yml and scripts/apple-release/summary.py to link downloads and explain manual store transfer. Kept the Play run title and version checks. Phase 1 keeps the unsigned evidence draft and collapses the review report. Removed the extra checklist file and simplified README, store guides and release messaging. Protected approvals, signature, credentials and all evidence requirements remain in force. An ordinary merge without reviewed evidence cannot sign. No deployment, credential use, store contact, application or database changes.

153 local Node tests and 19 Python tests passed, plus 12 wearable checks and Actionlint on six workflows. Added tests for archive collisions, missing history, build number rollover, downstream number consistency and signed download links. No live IPA or Play bundle generated. Hosted checks must run on the new revision. Revert this follow-up via PR to restore manual numbering and prior summaries without changing the owner policy.
