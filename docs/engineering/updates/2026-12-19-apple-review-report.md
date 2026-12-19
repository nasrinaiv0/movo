# Apple release report cleanup

19 December 2026 · Codex · main 59bc473 after #499. Draft #493 remains separate.

The owner requested fewer repeated review prompts. In scripts/check-store-compliance.cjs the Apple note skips the optional build worksheet. In scripts/prepare-store-review.cjs the summary groups related records, labels shared Google topics and distinguishes missing references from store decisions. See docs/store-compliance/IPHONE_REVIEW.md. The registers use different evidence paths and scopes. A broad category alone cannot certify specific Apple facts. Neither validator nor its approval requirements changed.

Local Node 24 verification with locked dependencies and lifecycle scripts disabled covered the reporting, readiness, store compliance, Apple rights and Apple release suites. The Apple build metadata command passed and the delivery rights command held on four missing references as expected. No live store, signing, deployment, user data, credentials or schema changes. Protected CI, independent review and separate release authorization remain required. Revert the reporting changes, tests and guide together through review to roll back.
