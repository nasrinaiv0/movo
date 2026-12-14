# PR #437 main reconciliation

- Original head: `53f1a2a7a009110afcd6baf751a31301b3820e71`; main: `594e35db42c03482c1762d75e4595e89f929be05`; base: `d96e4663646e8fad682a072154f3d1f706a95be8`.
- Merge the progress register and appended CSS additively. Preserve #433 native sheet CSS, #438 browser QA and every original seasonal scenery feature blob, including tests and translations.
- Validation: exact source relationships and candidate changed blob identities checked before branch update. Fresh CI, browser and native acceptance pending. No release or production promotion.
- Data/security: reconciliation only, no new API, financial or schema behavior. Roll back through a reviewed revert; original head retained.
