# Enable in-app reporting for compatible clients

28 December 2026 · Codex · fix/report-notice-rollout-20261228 · base 30b7686

The owner authorized the reporting rollout after [#541](https://github.com/nasrinaiv0/movo/pull/541) and [#542](https://github.com/nasrinaiv0/movo/pull/542). The website now includes the December 26 policy and confirms the reported text copy before submission. Installed clients can predate that copy. The earlier test setting only checked the server flag, so enabling it would advertise message reporting to every installed version with a working directory.

## Compatibility

In `src/lib/friends.js`, only directory and report requests advertise support for the message retention disclosure. In `api/friends/index.js`, require the exact notice header as well as the production flag before advertising or accepting a message report. An old client still has its directory, user reporting and blocking controls. Build new native packages from the merged revision to get the per-message report button.

The header identifies a client capability. It conveys no identity or evidence of consent and cannot authorize any action. Session, verification, message ownership, rate limits, MFA, reviewer restrictions, and the permitted payload remain unchanged. No schema change or new retention. The AI flag is separate. It applies to verified server-generated responses, with no backfill of older messages.

## Verification and release

The disabled setting tests alone did not detect this. Five new tests failed against the previous versions. The focused Friends, AI and chat suites then passed 85 tests, including omitted, stale and duplicate headers, a missing workspace, native and web transports and the report payload. TypeScript passed. Eight Friends browser profiles passed. Reviewed the 320 px confirmation screenshot using synthetic data. The regression for partial deployment keeps the server switch authoritative when a new client is present.

Use only production-scoped reporting flags. Verify the selected deployment matches the reviewed commit and that old clients still cannot request a copy. Moderation requires an existing authorized account, MFA and independent review. Never grant a new reviewer owner access as part of activation. Cases involving the sole eligible reviewer still require another authorized person. The flag does not resolve those cases. Signed-device and store checks remain independent of rollout approval.

Before reverting this change, disable message reporting and redeploy. Otherwise the earlier API would advertise it to old clients. An AI rollback must disable the AI report setting and retain existing review data. A change to server settings alone does not update an already deployed application.

## Build isolation follow-up

The approved production revision 30b7686 could not rebuild with AI reporting enabled. Two Jest suites inherited the Vercel value while using fixtures without a verified account and reportable-turn RPCs. The production build stopped with 23 failures, leaving its previous deployment in place. A local run with both reporting variables set to true reproduced all 23 failures.

In `src/lib/aiFallback.test.js` and `src/lib/nasrinaiApi.test.js`, make the legacy write path explicit in the fixture setup. The verified reporting fixture still enables the server path. Two additional history checks cover both settings and verify the server provenance projection. Neither a prompt nor a legacy reply becomes reportable. No runtime configuration defaults or application behavior changed. Both enabled and disabled test runs passed all 62 tests across the three affected API suites. Reverting only this follow-up would reintroduce deployment-sensitive tests. Keep production flags off until a compatible build is ready.
