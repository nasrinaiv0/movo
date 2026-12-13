# MOVO · Six Shortcuts prompts

Proposed wording for iPhone. Reviewed against MOVO’s request fields on 12 December 2026. These drafts have not been run on an iPhone. A successful request can create a real entry.

## Set up privately

1. Check that MOVO shows **Registered for background logging** and that the default account is correct. Start with **Log or Skip**.
2. Choose the matching trigger below on your iPhone. Copy only the text inside its block into Describe a Shortcut if available, or follow it by hand. If iOS cannot supply a required field, stop. A description cannot grant access to a missing trigger.
3. Inspect the resulting shortcut before adding credentials. Use only the HTTPS endpoint shown in MOVO. The examples assume https://movo.nasrinai.com/api/log. Confirm the address and check there is one POST and no other network action. For bank alerts, replace [APP NAME] locally.
4. In MOVO, use **Copy key** separately. In Get Contents of URL, replace the entire [MOVO AUTHORIZATION] header value with that clipboard value. It already includes Bearer. Never paste it into a generator, URL, message, or shared shortcut.
5. Review each variable in Shortcuts. Test Skip first. For Log, check Transactions before retrying a timeout. Keep only one active rule per intended source.

For bank alerts, use a narrow allowlist of completed transaction phrases in your bank’s language. If the device cannot reliably exclude security messages locally, choose Apple Pay or Siri. Use a private notification preview setting if amounts should stay off the lock screen.

## 01 · Apple Pay / Log or Skip

In Shortcuts → Automation → Transaction, select the Apple Pay cards to include. Choose Run Immediately if offered. Use the trigger input for the payment details.

```text
Build the actions for my Apple Pay Transaction automation, “MOVO Apple Pay”.
1. Read Amount, Merchant and Card or Pass from Shortcut Input. Stop if Amount is missing or zero. Format Current Date as ISO 8601 with time and time zone. Keep the formatted date for this run.
2. Show Amount and Merchant in Choose from Menu with Log and Skip. Under Skip, stop without sending anything. Put every remaining action inside Log.
3. Use Get Contents of URL once. POST to https://movo.nasrinai.com/api/log with Content-Type = application/json and Authorization = [MOVO AUTHORIZATION]. Leave this placeholder unchanged for me to replace privately.
4. Set Request Body to JSON. Use these exact field names, all values as Text. amount = Amount variable, merchant = Merchant variable, card = Card or Pass variable, source = literal “applepay”, occurredAt = Formatted Date variable. Preserve the capital A in occurredAt.
5. Get Dictionary Value for “message” from the response. If nonempty, use Show Notification titled MOVO with only that value. Otherwise stop. End Menu.
6. On a timeout or invalid response, stop without announcing success or retrying. No other network, clipboard or browser actions.
```

## 02 · Apple Pay / Automatic

In Shortcuts → Automation → Transaction, select the Apple Pay cards to include. Choose Run Immediately if offered. Use the trigger input for the payment details.

```text
Build the actions for my Apple Pay Transaction automation, “MOVO Apple Pay”.
1. Read Amount, Merchant and Card or Pass from Shortcut Input. Stop if Amount is missing or zero. Format Current Date as ISO 8601 with time and time zone. Keep the formatted date for this run.
2. Run without a menu or confirmation.
3. Use Get Contents of URL once. POST to https://movo.nasrinai.com/api/log with Content-Type = application/json and Authorization = [MOVO AUTHORIZATION]. Leave this placeholder unchanged for me to replace privately.
4. Set Request Body to JSON. Use these exact field names, all values as Text. amount = Amount variable, merchant = Merchant variable, card = Card or Pass variable, source = literal “applepay”, occurredAt = Formatted Date variable. Preserve the capital A in occurredAt.
5. Get Dictionary Value for “notice” from the response. If nonempty, use Show Notification titled MOVO with only that value. Otherwise stop.
6. On a timeout or invalid response, stop without announcing success or retrying. No other network, clipboard or browser actions.
```

## 03 · Bank or e-wallet notification / Log or Skip

Use Automation → Notification only if Shortcuts offers it. Select one trusted bank or wallet app. Create a separate rule for each app.

```text
Build the actions for my single-app notification automation, “MOVO Bank Notifications”.
1. Combine Shortcut Input Title, Subtitle and Body (or Message), one per line, in Text. Ignore missing lines. Stop locally for an empty alert, verification code, login, promotion, failed or pending transaction. Continue only for a completed transaction matching my bank’s chosen phrases. Keep the original wording. Do not extract an amount.
2. Show Text in Choose from Menu with Log and Skip. Under Skip, stop without sending anything. Put every remaining action inside Log.
3. Use Get Contents of URL once. POST to https://movo.nasrinai.com/api/log with Content-Type = application/json and Authorization = [MOVO AUTHORIZATION]. Leave this placeholder unchanged for me to replace privately.
4. Set Request Body to JSON. Use these exact field names, all values as Text. text = Text variable, app = literal “[APP NAME]”, source = literal “notification”.
5. Get Dictionary Value for “message” from the response. If nonempty, use Show Notification titled MOVO with only that value. Otherwise stop. End Menu.
6. On a timeout or invalid response, stop without announcing success or retrying. No other network, clipboard or browser actions.
```

## 04 · Bank or e-wallet notification / Automatic

Use Automation → Notification only if Shortcuts offers it. Select one trusted bank or wallet app. Create a separate rule for each app.

```text
Build the actions for my single-app notification automation, “MOVO Bank Notifications”.
1. Combine Shortcut Input Title, Subtitle and Body (or Message), one per line, in Text. Ignore missing lines. Stop locally for an empty alert, verification code, login, promotion, failed or pending transaction. Continue only for a completed transaction matching my bank’s chosen phrases. Keep the original wording. Do not extract an amount.
2. Run without a menu or confirmation.
3. Use Get Contents of URL once. POST to https://movo.nasrinai.com/api/log with Content-Type = application/json and Authorization = [MOVO AUTHORIZATION]. Leave this placeholder unchanged for me to replace privately.
4. Set Request Body to JSON. Use these exact field names, all values as Text. text = Text variable, app = literal “[APP NAME]”, source = literal “notification”.
5. Get Dictionary Value for “notice” from the response. If nonempty, use Show Notification titled MOVO with only that value. Otherwise stop.
6. On a timeout or invalid response, stop without announcing success or retrying. No other network, clipboard or browser actions.
```

## 05 · Siri dictation / Log or Skip

Create a new shortcut called Log to MOVO. Run it by name with Siri. Check microphone permissions before using it.

```text
Create an iPhone shortcut named “Log to MOVO”.
1. Use Dictate Text for one sentence about money I spent, received or transferred. Stop on cancellation or empty input. Keep the full sentence as Dictated Text. Do not extract an amount or invent a merchant.
2. Show Dictated Text in Choose from Menu with Log and Skip. Under Skip, stop without sending anything. Put every remaining action inside Log.
3. Use Get Contents of URL once. POST to https://movo.nasrinai.com/api/log with Content-Type = application/json and Authorization = [MOVO AUTHORIZATION]. Leave this placeholder unchanged for me to replace privately.
4. Set Request Body to JSON. Use these exact field names, all values as Text. text = Dictated Text variable, source = literal “siri_shortcut”.
5. Get Dictionary Value for “message” from the response. If nonempty, use Speak Text with only that value. Otherwise stop. End Menu.
6. On a timeout or invalid response, stop without announcing success or retrying. No other network, clipboard or browser actions.
```

## 06 · Siri dictation / Automatic

Create a new shortcut called Log to MOVO. Run it by name with Siri. Check microphone permissions before using it.

```text
Create an iPhone shortcut named “Log to MOVO”.
1. Use Dictate Text for one sentence about money I spent, received or transferred. Stop on cancellation or empty input. Keep the full sentence as Dictated Text. Do not extract an amount or invent a merchant.
2. Run without a menu or confirmation.
3. Use Get Contents of URL once. POST to https://movo.nasrinai.com/api/log with Content-Type = application/json and Authorization = [MOVO AUTHORIZATION]. Leave this placeholder unchanged for me to replace privately.
4. Set Request Body to JSON. Use these exact field names, all values as Text. text = Dictated Text variable, source = literal “siri_shortcut”.
5. Get Dictionary Value for “message” from the response. If nonempty, use Speak Text with only that value. Otherwise stop.
6. On a timeout or invalid response, stop without announcing success or retrying. No other network, clipboard or browser actions.
```

## When the preferred trigger is unavailable

Use the Bank SMS guide with a verified sender only when the device passes message content. Use the incoming message for text, the bank name for app and the literal bank for source. For an issuer’s Apple Pay app alert, use the notification guide and restrict it to completed Apple Pay alerts. Both follow the same local checks and private authorization step. If neither is supported, use Siri or enter the record in MOVO.
