# PR #434 main reconciliation

- Original head: `a5a7c236819edba766eddd6e88cb113deaa7598a`; main: `594e35db42c03482c1762d75e4595e89f929be05`; base: `d96e4663646e8fad682a072154f3d1f706a95be8`.
- Preserve native sheet glass, browser QA and Quick Add/dock feature blobs, including all tests and translations. Merge documentation and appended CSS additively; apply the verified dock documentation patch to main without dropping the native sheet record.
- Validation: exact source relationships checked. Candidate tree identities must be checked before branch update. Fresh CI, browser and native acceptance pending. No release or production promotion.
- Data/security: reconciliation only, no new API, financial or schema behavior. Roll back through a reviewed revert; original head retained.
