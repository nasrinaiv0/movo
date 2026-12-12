# Logged transaction edits and deletions

Codex added Edit and Delete to recorded transactions in Recent Logs. People can open subsequent pages of a large batch and use the same editor, confirmation, and archive flow as the Transactions screen.

The editor retains the original currency when the account stays the same. It accepts historical unassigned local records and includes the record's archived account in the account picker. New entries still require a wallet account. Local edits preserve the import reference and source.

Verification used fictional records. App regression tests exercise Apple Pay, file imports, Siri shortcuts and manual entries. A 390 × 844 Chromium run edited a local Apple Pay record, confirmed deletion, and reloaded the app. Production and signed-in device acceptance are pending.
