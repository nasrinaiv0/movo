# Evidence integrity and recovery index

All review-only financial fixtures below are the original verified package members, not integrated product changes. Verify SHA-256 using sha256sum or Python hashlib before running the tests. The original 13-member package was validated by Python (ZIP CRC and every recorded SHA-256) before preparing this handoff. Only its five text fixtures are copied into Git here; the full source SQL already exists at its exact Git path, and historical screenshot images remain available from original GitHub Actions artifacts listed in REVIEW.md.

| File under this directory | SHA-256 | Git blob |
| --- | --- | --- |
| financial-review/amount-contract.test.mjs | b4bf744c04be548e531438f5e69f13336839ee39bdc2b3318ae01ba49839b261 | d98dcdbf30fb57d2e2ec5b4b0eace97b8de0d504 |
| financial-review/amount-cases.json | 95203806df8c51ec50a0293c1804693b2cca0bdc57b747c4fb8b342ea2011bf5 | e980c10141bf15061a73b32c437ce7fdd94019a2 |
| financial-review/original-reproduction/logScheduledTransaction.mjs | 19623bd24ae2a4a0f45bd138e42ab1f4e920c3c99be557368ee222d652e46d60 | aa718bf6ef20433b4115f0e37d102413305cb7b5 |
| financial-review/original-reproduction/scheduleDates.mjs | b6781f7227dce4f18de0f8d17907c36f8892c072e7be9f7deaef5a5b064b4438 | 55426fb2c577e9880ce6062eacdd41003f864243 |
| financial-review/original-reproduction/repro.test.mjs | 7f876c0e1524c5c1fe0ef255be4518a2d7f1568d8a71cef53564c86839ba069f | d855296415033bd9475523c32fd6c1e83a804803 |
| ../../candidates/MOVO_CLIENT_ACL_FOLLOWUP.sql | d75a21b41bd13ed465f9fb4a5c43da39b93859000172dcf2b5dc01128fa24dae | b003018d7e5ed5e20881c8c11bba3d1da0e2f316 |

## Original package evidence not duplicated into Git

The original MOVO-ACL-accepted-review-package.zip contains the initial and final amount test logs, original schedule repro log, offline contract test log, complete review handoff and two verified historical simulator contact sheets. Obtain that package from the owner if needed. Raw authoritative SQL acceptance logs are GitHub run 47678754071; original simulator artifact IDs and artwork locations are in REVIEW.md. The contact sheets have SHA-256 c1a7451418a1ff4d11a29d369c2e71d70914bc8220475aa9e8ee312b8182f9f5 (#378 iPhone) and 78daf5533cd7b7568ec2087222d5107e781e2756dd337e11e0e99955b12ad326 (#379 iPad). Do not invent missing images, reuse unrelated screenshots as new acceptance, or claim raw artifact hashes from contact sheet hashes.

## Scope
Review-only tests use fictional data, no external calls or credentials. A green reproduction intentionally confirms the original bug; it is not a corrected product regression. The new handoff branch is not the exact tested code SHA. Review HOLD remains binding.