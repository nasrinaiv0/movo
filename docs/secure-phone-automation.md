# MOVO secure phone automation

## What is implemented

- `POST /api/log` registers a device key for a signed-in MOVO user, revokes a key, or records a payment.
- Raw device keys are never stored in the database. The server stores SHA-256 hashes.
- Background logging uses a bearer device key in the HTTP Authorization header and a JSON POST body; transaction details are not put in URL query strings.
- A server-side PostgreSQL function verifies account ownership, rate-limits each device (10 successful requests/minute and 200/day), and records an idempotency event and expense atomically.
- A repeated event with the same source, amount, merchant, account/card hint and transaction minute (or same bank reference) returns the original transaction instead of inserting another.
- **Cross-source deduplication (2026-11-02, `log_automation_transaction_v2`).** One purchase reported by several channels (a wallet shortcut, bank SMS/notification, Google Pay, a voice log, or a hand entry) is stored once. Within one person's records, with the same type, amount and currency, a request is a duplicate when: the external reference is the same (any time); or it is within 15 minutes and the merchant agrees (equal, contained, or a shared word of 4+ letters); or it is within 3 minutes and the earlier record came from a different automation channel (a wallet payment and its bank alert often name the merchant differently). Different references never merge; income never merges with expenses. A per-user advisory lock serialises concurrent requests from different devices. The in-app link path applies the same idea with `src/lib/duplicates.js` (`findDuplicate`).
- **Source attribution.** `transactions.source` stores the real channel: `applepay`, `googlepay`, `bank`, `notification`, `siri_shortcut`, `android_assistant` (plus the original `manual`, `csv_import`, …). Before migration `20261102010000` the check constraint rejected `applepay`/`googlepay`/`bank`, so every source-aware automation insert failed; this was reproduced locally and against the production constraint definition.
- **Event log.** `movo_automation_events` records each accepted request with its `source` and `outcome` (`created` or `duplicate_cross_source`) and the transaction it points to.
- The API rejects invalid amounts, malformed dates, unregistered/revoked keys, missing accounts, and ambiguous account matches.
- The token and event tables have RLS enabled and no direct privileges for `anon` or `authenticated`. The RPC is executable only by `service_role`.

## Review without a device key on iOS 16+

Open **Shortcuts → Apps → MOVO**. Choose an action below. Manual review of a single expense or income, including a spoken one, is available on Free in local mode. Cloud write rules still apply. Transfer, alert and Apple Pay automation retain their existing plan checks. The receipt scanner follows its existing Gold or Platinum entitlement. No action can send money. MOVO opens for review even if **Log without asking** is enabled for background logging.

| Action in Shortcuts | Input | In MOVO |
| --- | --- | --- |
| Review an expense in MOVO | Amount, merchant, optional account name | Edit and save a purchase |
| Review income in MOVO | Amount, payer, optional account name | Edit and save income |
| Review a transfer in MOVO | Amount and two different account names | Confirm an earlier transfer between your own accounts in the same currency |
| Review a wallet payment in MOVO | Map Transaction input to Amount, Merchant and optional Card or Pass | Confirm the expense |
| Review a payment alert in MOVO | Select Bank or wallet app, Bank SMS, Wallet or Card issuer. Map the alert text and optional institution name | Inspect the recognized payment. Pass only a completed payment from a trusted sender |
| Review a spoken transaction in MOVO | Dictate Text or a sentence such as “I transferred 500 from Cash to Savings” | Confirm the type, accounts, currency, amount and description |
| Open a MOVO automation | Receipt scanner, Scheduled transactions or Automatic logging | Open the selected screen with the usual plan checks |
| Ask MOVO on this device | One question | Open a private answer after unlock |
| Open a MOVO financial tool | Spending, allowance, bills, planning, accounts, voice, money flow, recent transactions, spending breakdown, renewals, net worth, budget limits, savings goals or the widget gallery | Show the selected tool, never switch identity automatically |
| Hide balances in MOVO | None | Turn balances off in MOVO and on its widgets. Only the eye button turns them on again |

For expense and income reviews a category or note may be included. A recurring phrase remains a note. Check the proposed date, time, currency and wallet. An intent request UUID is used only to drop repeated handoffs. A new app-owned transaction ID is reused on save retries.

Start with a fictional example in **Settings → Automatic logging → Test shortcut**. Select a source and tap **Preview**. Voice includes examples for all three transaction types. Only the preview runs on-device. It neither registers the input nor calls the logging API. The surrounding settings screen may still register an eligible device for background logging. Closing the tester or changing source clears the example. The Wallet payment input expects a positive numeric amount with a decimal point. Dictation supports English and Filipino patterns. A single amount and a description are required.

For expenses, income, transfers and wallet payments, you can also pass the currency code and the original transaction date from Shortcuts. Omit them to choose an account currency during review and use the current time. Dictation accepts clear amounts such as “one hundred and fifty pesos” or “dalawang daan”. Use digits for decimals and ambiguous amounts such as “one fifty”.

The native bridge carries a single request in app memory for at most two minutes. A second request cannot overwrite it. MOVO waits for setup, unlock, account loading and any open sheet. Changing accounts discards the request. Ambiguous names remain unselected. Choose an active account in the detected currency. Close the review to discard the draft. Save uses the existing duplicate checks and offline sync behavior. No bearer key, URL or clipboard is used for the review.

The [iOS 27.3 developer preview](APPLE_SDK_INTEGRATION.md#siri-ai-developer-preview-on-ios-273) adds three structured review tools on eligible internal builds. The assistant cannot read balances or list accounts through these tools. The app does not read Wallet history. Use only the inputs Shortcuts actually offers on the device.

## Required deployment configuration

The MOVO Vercel Production environment needs:
- `REACT_APP_SUPABASE_URL` (already used by the client) or `SUPABASE_URL`
- `REACT_APP_SUPABASE_ANON_KEY` (already used by the client) or `SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY` (server-only secret; never prefix it with `REACT_APP_`)

The current Vercel project has the existing client Supabase variables and a production `SUPABASE_SERVICE_ROLE_KEY`. Do not expose or print the service-role value.

## Registration and use

1. Sign in to MOVO with cloud storage enabled.
2. Open Settings → Automatic logging and keep the sheet open until it says the device is registered.
3. Choose the bank or e-wallet, then use **Copy prompt** to generate the steps for the selected source and confirmation mode. Every condition names exact words and every value is one Shortcuts can use as written ([why](engineering/updates/2026-12-24-shortcut-prompts.md)). After checking the generated actions, use **Copy key** separately to replace the entire `[MOVO AUTHORIZATION]` header value in the HTTP action. Keep the key out of prompts and URLs.
4. Add the trigger inside the new shortcut (Edit → Automation) on iOS 27, or from the Automation tab with Run Immediately on earlier versions. The Choose from Menu action still asks the user to select Log or Skip.
5. Under Log, use Get Contents of URL, POST, JSON body, and `Content-Type: application/json`. Under Skip, stop the shortcut without making a request.
6. Check the preview first. Verify deduplication with fictional records in an isolated account. If MOVO cannot confirm a database result, inspect the ledger before retrying.
7. Use Reset key to revoke the old server token before the app registers the replacement.

## Request contract

`POST /api/log` with `Authorization: Bearer <device-key>` and JSON:
- `amount` (required, positive number under 1,000,000,000)
- `merchant` (required, up to 160 characters)
- `card` or `account` (optional account-name/institution hint; must uniquely match unless the user has exactly one active account)
- `source` accepts `wallet_payment`, `googlepay`, `bank`, `notification`, `voice_shortcut` or `android_assistant`. New recipes and review links map `wallet_payment` and `voice_shortcut` to the existing `applepay` and `siri_shortcut` channels before parsing or duplicate checks. Installed shortcuts can keep using the existing identifiers. Unknown sources still default to `notification`.
- `type` (optional `expense` (default) or `income`)
- `currency` (optional ISO code; defaults to the matched account's currency)
- `category` (optional; otherwise guessed from the merchant)
- `occurredAt` (optional ISO date)
- `reference` (optional bank/transaction reference)
- `text` (voice paths only, instead of `amount`/`merchant`): one spoken sentence such as “I spent 150 pesos on lunch using my cash”. It is parsed on the server (`api/_lib/voice.js`); unclear speech (no amount, several amounts, no description) returns `422 clarification_required` and logs nothing.

Responses: `200 { success, duplicate, matchedBy: null | "request" | "cross_source", transactionId, type, amount, currency, merchant, source, message }` (`message` is a short sentence for the voice assistant to speak), `400 invalid_transaction`, `401 device_not_registered`, `409 account_match_required | account_required | account_invalid`, `422 clarification_required`, `429 rate_limited`, `500 automation_request_failed` (no internal details).

Registration uses `action: "register"`, a Supabase user access token in the Authorization header, and the device key in the JSON body. Revocation uses `action: "revoke"` with the old device key in the Authorization bearer value; possession of that key can revoke only itself, even if the user has signed out.

## Platform limitations

- A Shortcut's Choose from Menu is interactive; it cannot be both a silent, unattended flow and a user-confirmed Log/Skip decision.
- Get Contents of URL avoids opening Safari, but iOS may still show system UI depending on the action and OS version.
- iOS does not guarantee a general App Notification automation trigger for every banking app. Only configure a bank-notification trigger if the user's iOS version actually offers it.
- Local-only MOVO accounts cannot be written by a server endpoint because their data lives only in that browser. Secure background API logging requires signed-in cloud storage.

## Reliability rules for the iPhone Shortcut (2026-11-02)

- Every `/api/log` reply carries `success` and a plain `message`, for failures too; the Shortcut shows or speaks `message` as-is, so it never reports a payment as logged unless the server stored it (or found it already stored).
- A Wallet payment without a merchant name is kept as “Wallet purchase” instead of being rejected.
- A per-device **default account** (Automatic logging → Default account, stored as `movo_automation_tokens.default_account_id` and re-checked for ownership on every write) is used when the Wallet card name does not match exactly one account.
- **Account matching (2026-11-02, PR #133):** account names follow the bank, so a BPI card and a BPI bank account are both "BPI". When the Wallet card name (or a spoken account hint) fits several accounts at one bank, the payment goes to that bank's **bank account**. A distinctive word also matches ("GoTyme Debit" finds GoTyme Bank); exact last-4 digits still name the card; two bank accounts at one bank are never guessed between (the default account is used). The same rule applies to `/api/log` and to in-app review links.
- **Review inbox.** Once the device key is verified, MOVO tries to save an unmatched payment, unclear amount, invalid entry or rate-limited request in `movo_automation_inbox` through the service-role function `record_automation_failure` (retry-safe, 100 per person per day). The reply says "Saved in MOVO so you can log it from the app". The person logs it to a chosen account, or dismisses it, from the "While you were away" sheet. Needs migration `20261102020000` (not applied in production as of 2026-11-02; until then failures are not stored, and the reply says only what failed).
- The copied prompt and the on-screen steps come from one recipe (`shortcutRecipe` in `src/lib/autoLog.js`) naming the exact actions: Format Date (ISO 8601 with time) → Get Contents of URL (POST, Authorization header, JSON body) → Get Dictionary Value `message` → Show Notification (or Speak Text for voice entries). When using “Describe a shortcut”, open the generated shortcut and compare it with the steps before relying on it.

## Manual setup per platform (verify on a real device)

Verify the selected trigger and exact Shortcuts input on a physical device with isolated test data before relying on it.

**Prerequisites:** apply migration `20261102010000_automation_sources_and_cross_source_dedup.sql`, deploy the API, sign in to MOVO with cloud storage, open Settings → Automatic logging and wait for “registered”.

**iPhone — Wallet payment (“MOVO Wallet payment”).** Shortcuts → Automation → + → Transaction → choose cards → Run Immediately. Use the in-app *Auto log* (silent, then a notification) or *Require validation* (Log / Skip menu) prompt with “Describe a shortcut”, or build it manually: Get Contents of URL → `POST /api/log`, JSON `{ amount, merchant, card, source: "wallet_payment", occurredAt }`, header `Authorization: Bearer <device key>`.

**iPhone — Voice shortcut (“Log to MOVO”).** Use the in-app *Voice shortcut* prompt, or manually: Dictate Text → Get Contents of URL (`POST /api/log`, JSON `{ "text": <Dictated Text>, "source": "voice_shortcut" }`) → Get Dictionary Value `message` → Speak Text. Ask your voice assistant to “Log to MOVO”, then “I spent 150 pesos on lunch”.

**iPhone — bank and e-wallet notifications (iOS 27+, the default setup).** See the next section. On older iOS there is no trigger for another app's notifications; use Wallet payment or Voice shortcut there.

**Android Google Pay, bank notifications and SMS.** Under Settings → Automatic logging, select the source and copy its setup into an on-device automation app such as MacroDroid or Tasker. For Google Wallet, turn on the Google Pay connector in MOVO first. Turning it off makes subsequent Google Pay requests return `ignored: true` without writing a transaction or inbox item. Turn off the rule in the automation app to stop it sending requests. Existing device keys retain their Google Pay access at migration time. Newly registered devices start off.

Select only the Wallet or bank app that should send transaction alerts. For SMS, filter on the known bank sender and completed transaction alerts before forwarding. The automation sends the alert text and app name to `POST /api/log`, with the device key in the Authorization header. Google Wallet rules use the Wallet app name and any issuer or card details in the alert text. The source values are `googlepay` for Wallet, `notification` for bank push, and `bank` for SMS. The parser ignores codes, pending or declined transactions, and promotions. A message with several plausible amounts goes to review. A repeated Wallet or bank alert is handled by the existing deduplication rules.

**Wallet payments beyond contactless taps.** The Wallet transaction automation continues to cover events it receives. The Card issuer alerts recipe also supports completed online and in-app purchases when your issuer explicitly identifies a wallet payment in a notification and your version of Shortcuts offers that trigger. The two recipes use the `applepay` and `notification` sources so the existing cross-source duplicate checks can compare their records. Issuer texts can use Bank SMS when Shortcuts supplies the message content. A direct FinanceKit connection for Wallet transaction history requires a platform entitlement and supported accounts and regions.

**Android — voice (Gemini / Google Assistant).** Gemini does not run arbitrary web requests by itself. Use an automation app's assistant/voice trigger (or a home-screen shortcut with speech input) that sends `{ "text": <spoken text>, "source": "android_assistant" }` and reads back `message`. Capabilities vary by device, language and assistant rollout; confirm on the person's phone.

**Review links.** The advanced template opens a confirmation screen. Leave credentials out of the URL. On iOS, prefer the native review action so even the payment details remain outside URL history. Rotate a key that was previously placed in a link or prompt.

## Which bank an alert belongs to

`src/lib/automationInputs/banks.js` is the one list of bank names and other spellings, used for the alert and for the
person's accounts ("Landbank" is "Land Bank of the Philippines"). In order:

1. **The app that sent the alert.** It always wins over a bank named in the text, which can be the payee.
2. **Without a usable app name** (empty, "Messages", an unfilled field, a phone number, the alert itself): the alert's own heading
   ("GCash", "BPI: …"), then wording that says it is the person's bank ("your BPI account", "via GCash", "BDO card").
   "Sent to GCash", "received from BPI" and "at Maya Boutique" name nothing. Two banks left means no answer.
3. **The Default account**, if one is chosen.
4. **Review.** Nothing is guessed: the alert waits in "While you were away".

A named bank only finds accounts of that bank, or accounts with no known bank. Names match as whole words, so "GCash"
never finds "Cash". A wallet app (Apple, Google or Samsung) is never itself the bank: its alerts are read for the card.

## Bank and e-wallet app notifications

MOVO can log from bank and e-wallet app notifications or from a selected bank's SMS alert. On iOS versions that offer the
Shortcuts **Notification** trigger, it can run when a chosen app posts a notification. MOVO reads the text on the server
(`api/_lib/messageText.js`).

- **iPhone (iOS 27 or later):** one shortcut covers every bank (2026-12-24). In the shortcut: Edit → Automation →
  **Notification** → App: one of your bank or e-wallet apps, then tap + beside it to add each of the others. Leave
  Filter empty. To log while the phone is locked: Info → Privacy → Allow Running When Locked. Actions:
  1. **Text:** Shortcut Input › Title, Subtitle and Message, one per line.
  2. **Get Contents of URL:** `POST /api/log`, header `Authorization: Bearer <device key>`, JSON
     `{ "text": <Text>, "app": <Shortcut Input › App>, "source": "notification" }`.
  3. **Get Dictionary Value** `notice`.
  4. **If** it has any value, **Show Notification** with it.

  `notice` is present for a new record or a problem, and left out for duplicates and ignored notifications (OTPs,
  promos, log-in alerts), so the shortcut is silent for those. MOVO → Settings → Automatic logging → **Bank
  notifications** shows the same steps and copies them as a prompt for *Describe a shortcut*. With “Log without
  asking” off, a Log / Skip menu shows the notification first. Shortcuts made earlier for one bank, with its name
  typed in `app`, keep working.

  Shortcuts guides describe several apps in one automation and an App value for the alert. MOVO has not tested either on a phone.
  Without a usable App value, MOVO reads the bank from the alert (next section) or keeps it for review.
- **Android:** a notification-listener automation (for example MacroDroid or Tasker: trigger *Notification Received*
  for all your bank and e-wallet apps in one rule; action *HTTP Request* POST to `/api/log`) sending
  `{ "text": "<notification title and text>", "app": "<app name>", "source": "notification" }` and the same
  Authorization header.
- **Wallet alerts (2026-12-14):** the **Transaction** trigger only runs for taps at a terminal. Wallet
  also posts a notification for wallet payments the card issuer reports, including online and in-app purchases.
  Shortcuts → Automation → + → **Notification** → App: **Wallet** → Run Immediately → turn off Notify When Run, with
  the same Text / Get Contents of URL steps and `{ "text": <Text>, "app": "Wallet", "source": "notification" }`.
  MOVO → Settings → Automatic logging → **Wallet alerts** shows the steps. For `app: "Wallet"` the server reads
  the title as the card name (or the store, when the body names the card after "with") and the body for the amount,
  type and store, so a card called "Amore Cashback" is not read as income. Wallet notices without an amount (card
  added, order or pass updates) and declined or pending payments are ignored and not stored. A tap that the Transaction
  automation already logged is a different automation channel, so the 3-minute cross-source rule stores it once.
  Notes read "Logged from Wallet".
- Bank SMS uses `source: "bank"` for backwards compatibility. Its setup limits forwarding to a sender that the person selected.

What the server reads:

| Message | Stored as |
|---|---|
| "You have paid P5.13 via GCash to PYMY Connect IQ on 10-04-26 03:01:06 AM. Ref. No. 342984713" | Expense · PYMY Connect IQ · GCash · 2026-10-04 03:01 PH time · Ref 342984713 |
| "You have received PHP 1,500.00 … from JUAN D." | Income · JUAN D |
| "You have sent PHP 500.00 to MARIA S. …" | Transfer out (category Transfer) |
| "You have successfully cashed in PHP 2,000.00 from BPI …" | Transfer in (category Transfer) |
| "Your account ending 1234 was debited PHP 1,250.00 … at SM SUPERMARKET" | Expense · SM SUPERMARKET · account hint "BDO 1234" |
| "Payment successful · You've paid ₱150.00 to Jollibee" (push) | Expense · Jollibee |
| "Your BDO card ending 1234 was used for PHP 2,500.00 at SM STORE" (push) | Expense · SM STORE · account hint "BDO 1234" |
| "Get ₱50 cashback when you pay bills today" (promo) | Ignored, not stored |
| Wallet: "BPI Amore Cashback Card" / "₱1,250.00 at SM Supermarket" | Expense · SM Supermarket · account hint "BPI" |
| Wallet: "Starbucks" / "₱180.00 with BPI Amore Card" | Expense · Starbucks · account hint "BPI" |
| Wallet: "BPI Amore Cashback Card" / "Your card is ready to use with your wallet." | Ignored, not stored |

- The amount is the transaction amount, never a balance, limit or fee. Dates without a zone are Philippine time
  (MM-DD-YY, as GCash and Maya write them). Phone numbers are removed from names.
- The reference number goes to `external_reference`, so the same message sent twice, or the same payment also
  reported by the wallet, is logged once (the existing cross-source checks).
- **One-time codes, log-in alerts and promos are ignored and never stored** (`ignored: true`). A payment message
  without a readable amount is kept in "While you were away" for the person to log by hand.
- The full message text is kept in the transaction note, like the reference app, so the person can check it.
