# Home header integration with release and billing changes

Codex · 2026-12-17 · PR #458

Merge main 44bf3590 into the approved Home branch at 060bd949. The only conflict was two sets of additions to docs/PR_PROGRESS.md. Preserved the App Store ID validation note and all four Home notes. No source or behavior changes were needed during resolution.

Before this note, the merged Git tree matched the isolated rehearsal at this step. The combined rehearsal with the other approved branches passed 2,453 tests, the production web build, 53 Android workflow checks and the Java launcher checks. This is preparation only. The exact branch still needs hosted checks. If rollback becomes necessary after integration, revert the feature PR on a reviewed branch while preserving the other main changes.
