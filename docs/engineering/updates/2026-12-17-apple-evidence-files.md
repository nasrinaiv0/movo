# Validate Apple review file references

Codex · 2026-12-17 · base 16a957e6

The Apple rights preflight in scripts/check-app-store-rights.cjs used an existence check for reviewed items. A test with a reference to the evidence directory itself passed as reviewed. This affected both the archive preflight and the final submission check.

The shared submissionGaps function now requires a nonempty regular file inside the canonical review directory. It resolves the checkout first for macOS temporary paths and rejects links in the evidence path. Existing nested redacted files remain supported. Reviewers remain responsible for the contents. No evidence, credentials, metadata or signing configuration changed.

The focused regression in scripts/check-app-store-rights.test.cjs failed on the original implementation. After the change, 43 release contract tests and 14 Apple Python checks passed, including nested files, empty files, directory references and symlinks. The iOS source readiness check passed. Independent acceptance, real Apple evidence, environment setup and signed delivery remain open. Revert this commit as a unit to roll back the file check.
