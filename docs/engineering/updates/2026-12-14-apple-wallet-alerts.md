# 2026-12-14 — Apple Wallet alerts for online and in-app Apple Pay

Owner request: automation should also read Apple Wallet notifications, so Apple Pay used online or in apps (not a tap at a terminal) is logged.

## Behaviour

- New setup in Settings → Automatic logging → **Apple Wallet alerts** (iPhone). The recipe uses the iOS 27 Shortcuts Notification trigger with App: Wallet and posts `{ text, app: "Wallet", source: "notification" }` to `/api/log`. It works fully automatically or with Log / Skip, like Bank notifications.
- `api/_lib/messageText.js`: for `app` "Wallet" / "Apple Wallet", the first line (the card name in Wallet) never decides the type, amount or store. The body does. The card name, or the card named after "with", becomes the account hint. When the body names the card after "with", the title is the store. Without a store the payment is "Apple Pay purchase" (or "Apple Pay refund"). Wallet notices with no amount, and declined or pending payments, return `not_a_transaction` and nothing is stored.
- `api/log.js`: notes for these requests read "Logged from Apple Wallet".
- No database change. Wallet alerts use the existing `notification` channel, which differs from `applepay` (tap trigger), so the existing 3-minute cross-source rule in `log_automation_transaction_v2` stores a tap reported by both channels once.
- Fix found while testing: `NOT_THE_AMOUNT` matched "fee" inside words such as "Coffee", so "₱150.00 at Coffee Bean" lost its amount. The fee/balance words now need a word boundary.

## Validation

- Tests: `messageText.test.js` (Wallet formats, refunds, declined/pending, non-payment notices, Coffee Bean), `automationApi.test.js` (Wallet request stored as notification expense on the BPI account, note label, non-payment ignored), `autoLog.test.js` (recipe and prompt), `AutoLogSheet.test.js` (new option shows the Wallet trigger).
- 11 translations for the two new labels (`src/i18n/catalog/zzzz-apple-wallet-alerts-20261214.js`).
- Not verified on a device: the exact Wallet notification wording differs by issuer and iOS version. The parser accepts the formats above; other wording falls back to the existing review path.
