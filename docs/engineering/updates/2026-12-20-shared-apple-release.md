# One Apple environment for signing and TestFlight

2026-12-20 · Codex · fix/shared-apple-release · main 364ebe8

[Run 19](https://github.com/nasrinaiv0/movo/actions/runs/50574561092/job/156056017051) produced an IPA but the delivery job received an empty OWNER_ID in its separate environment. Per owner direction both jobs in .github/workflows/apple-app-store-release.yml use apple-app-store-release. The release and authorization scripts in scripts/apple-release now describe and check the same environment. The setup guide and owner checklist cover the change.

Sharing credentials also shares the protection policy. Enabling reviewers gates signed builds as well. The owner reviews the build and then the artifact for delivery, with another authorized operator dispatching because the existing release preflight requires prevented self-review. The delivery check requires two matching approval records on this fresh run. If GitHub returns only one, delivery stays blocked. Verify the second prompt and review history on an authorized run before relying on this path. Keep existing branch restrictions, no bypass, exact head checks, rights checks and signing controls. No settings, credentials, schema, financial data or live delivery changed.

Local verification used Node tests for scripts/apple-release/*.test.cjs and scripts/check-movo-release-ci.test.cjs (59 passed), Python discovery under scripts/apple-release (29 passed, two macOS codesign checks skipped) and git diff --check. Tests cover absent, single, wrong-user, wrong-environment and valid paired approvals. CI and live Apple verification remain outstanding. To roll back, disable optional delivery and revert this change, then review environment settings separately.
