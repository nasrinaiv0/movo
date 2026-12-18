# Independent iPhone reviewer setup · 2026-12-18

Codex · feat/iphone-review-key from 894fa2e68ff26316540996326968ad4179928b60

## Problem and implementation

Existing verification accepts Ed25519 over the unmodified manifest. No phone custody or signing tool was supplied. No checked-in reviewer public key or detached manifest signature found. GitHub returned 403 on secret name lists for Actions and both store environments. This does not establish absence. Existing trust must be checked with the administrator and reviewer before generation.

- tools/reviewer/index.html is a standalone offline signer outside MOVO public assets. Generation requires an explicit reviewer declaration and password confirmation. Only encrypted backup bytes are offered for download. Authenticated restoration, a random challenge and matching key verification precede PEM display. The restored key is non-extractable. Network return, page exit and the unlock timer clear the session.
- .gitignore excludes .movo-key backups. This is defense in depth only. Never move backups into a checkout.
- .github/workflows/phase1-ci.yml adds public file and candidate digests on a clean checkout and runs scripts/iphone-reviewer.test.cjs with disposable test keys. No reviewer secret access or signing of repository evidence. No changes to release workflows, verifier, trust, production, database, application or approvals.
- docs/store-compliance/README.md links IPHONE_REVIEW.md. See docs/PR_PROGRESS.md for the index.

## Validation

Node 26 with existing js-yaml. node --test scripts/iphone-reviewer.test.cjs scripts/check-store-compliance.test.cjs scripts/moderation.test.cjs scripts/check-movo-release-ci.test.cjs scripts/apple-release/*.test.cjs passed 53/53. Includes wrong password, tampering, non-extractability, different key, changed bytes, pending evidence and CSP integrity. node scripts/check-store-compliance.cjs --lint, actionlint .github/workflows/phase1-ci.yml and git diff --check passed. Local isolated browser tests used only disposable test keys and synthetic data, no customer or production records.

Chromium 390 × 844 passed generation, file download and restore, pending refusal, explicit signing, signature download verified by the original Node verifier and reconnect clearing. Inspected empty setup screenshot. Playwright WebKit 26.5 offline emulation failed to read local files (NotReadableError). With HTTP requests blocked after load and navigator offline and reconnect events simulated separately, WebKit passed using the downloaded bytes as file input. Temporary Linux libraries supplied outside the repository. Neither test establishes physical iPhone or iOS Files behavior.

## Hold and rollback

Do not use real credentials until independent code review, isolated HTTPS distribution, physical iPhone offline round trip with disposable material, verified absence of a trusted key and express authorization. A local declaration cannot enforce reviewer identity. A compromised serving origin or device could steal a key. Compare approved hashes separately and keep the reviewer independent. No public or private production key was generated. No signed evidence added. Check PR for exact CI.

Withdraw the page or revert this PR through normal review. Keep encrypted backups and valid trust records under reviewer control. Suspend releases and require separate rotation approval on suspected compromise.
