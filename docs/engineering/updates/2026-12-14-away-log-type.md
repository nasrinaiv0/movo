# 2026-12-14 — Choose expense, income or transfer for a payment that was not logged

Owner request: in **While you were away**, a phone automation that failed should be loggable as an expense, an income or a transfer.

## Behaviour

- `components/RecentLogsSheet.js`: tapping **Log** on a "Not logged" item shows a three-way **Expense / Income / Transfer** control (the existing `seg-control three` style). The alert's own direction is selected first (an income alert starts on Income; everything else on Expense).
- **Transfer** relabels the account picker **From account** and adds **To account**, which never lists the account already chosen. **Log** stays disabled until both are set.
- `lib/inboxLog.js` (`inboxLogPayload`) builds the record:
  - expense: the guessed category;
  - income: category Income;
  - transfer: category Transfer plus `transfer_to_account_id`. Both accounts (and the alert, when it has a currency) must share one currency, the same rule as Add transaction and card payments. Otherwise nothing is saved and the existing message explains why.
- The automation's source and reference are kept, so the record still reads as Auto and duplicate detection is unchanged. `App.js` `logInboxItem` uses the helper, then marks the inbox item logged as before.
- No new strings: every label and message already has 11 translations. No database change: `apply_movo_sync_operation` already accepts transfers from any permitted source.

## Validation

- `src/lib/inboxLog.test.js`: expense, income and transfer payloads; refusals for a missing, identical or other-currency destination; the default direction.
- `src/components/RecentLogsSheet.test.js`: the type control, income submit, and transfer submit with a destination that excludes the source account.
- Full suite, typecheck and strict build are listed in the PR for its head.
