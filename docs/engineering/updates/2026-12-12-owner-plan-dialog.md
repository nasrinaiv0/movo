# Manage plan from the selected user

2026-12-12 UTC · Codex · [PR #423](https://github.com/nasrinaiv0/movo/pull/423) · based on 43e2fb0d

## Problem and fix

Manage opened an inline editor below up to 50 accounts. On a phone the selected row could be off screen, and changing the proposal left a previous confirmation checked. In `src/owner/OwnerConsole.js`, Manage now opens `src/owner/OwnerPlanDialog.js`. The dialog identifies the masked account, account ID, current plan and source. The owner can grant Gold or Platinum for 1–366 days with an audit reason. Changing the recipient, plan, duration or reason requires confirmation again.

The browser dialog keeps focus inside, handles Escape and restores focus on dismissal. `src/owner/OwnerWorkspace.css` keeps the form scrollable on short displays and shows the actions separately on tall displays. Saving blocks repeat submission. The dialog requires the server's success response and grant ID before it reports success. It leaves uncertain results open with a prompt to check the ledger. Successful grants refresh the directory and any active cross-page search.

The existing verified-user, MFA, server authorization and audit controls remain in force. This creates expiring complimentary access. It does not alter store billing. No database changes or live grants.

## Validation

- `src/owner/OwnerConsole.test.js` reproduced both missing-dialog failures before the implementation. The focused Jest run then passed 17 tests including recipient changes, invalid duration, confirmation resets, duplicate submissions and uncertain results.
- Node 26.14.0, `npm run typecheck`, `CI=true npm test -- --runInBand` and explicit React ESLint checks of the three changed JS modules exited 0. All 2,160 tests passed in 314 suites. Existing act and timer warnings remain.
- The optimized `CI=true GENERATE_SOURCEMAP=false node_modules/.bin/react-scripts build`, `npm run postbuild` and `node scripts/ui-qa/owner-console.cjs` passed on a fictional local build. Chromium checked focus, dismissal without a write, invalid and valid reasons, an intercepted seven-day Platinum grant with the exact payload and the banner. Tested at 320, 390, 768, 1024 and 1440 px with light and dark screenshots and no horizontal overflow.
- [Phone](2026-12-12-owner/plan-390-light.png) · [Desktop](2026-12-12-owner/plan-1440-dark.png)

## Review and risks

The [prior iOS job](https://github.com/nasrinaiv0/movo/actions/runs/49011854996/job/150752793738) completed unsigned compilation and iPhone checks, then simctl reported an already stopped device at cleanup (149). The iPad check did not run. Require latest CI and independent review. Check a physical phone with the keyboard open and use a disposable staging account for end-to-end privileged writes. No production promotion. Revert this follow-up commit to restore the inline form without changing entitlement history.
