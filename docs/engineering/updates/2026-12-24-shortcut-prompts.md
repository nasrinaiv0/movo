# Shortcuts prompts that can be built

2026-12-24 · branch `fix/shortcut-prompts-20261224`

The owner reported that the prompts copied from **Settings → Automatic logging** do not work in Shortcuts.

## What was wrong in the prompts

Since 12 December (`824ce813`) every prompt asked for things a shortcut cannot do as written:

| In the prompt | Why it fails |
| --- | --- |
| "Stop … unless Text matches a completed transaction from the chosen sender" | An If compares text with given words. It cannot judge meaning. |
| "If the local filter cannot be applied, stop" | Tells the generator to give up on that step |
| `app = the selected institution's name as plain text` | Sent as it stands, no account matches it and MOVO answers `409 account_match_required` |
| "Body (some iPhones call Body "Message")" | Not one value |
| Tap paths and "If available on iOS 27 or later" inside the prompt | Instructions for the person, mixed with the actions |

The opening sentence that said what the shortcut is for had been removed at the same time.

## What the evidence does and does not show

- The last record saved by a shortcut is from 11 December and the last one kept for review from 12 December. The new wording reached the website on 13 December, so it does not explain why logging went quiet before that.
- The request logs show the device being registered on 23 December and no request with a valid device key in the two days around it. A malformed key is refused before any lookup and leaves no trace there, so this does not separate "never built" from "placeholder never replaced".
- A key belongs to the sign-in that registered it. After signing out it is refused until Automatic logging is opened again, and MOVO's reply says so. This is intended and unchanged.
- Bank alerts also failed earlier with `account_match_required`, because no default account is set.

## What changed

- **Conditions name words.** One-time codes still stop on the phone, by the words that give a code ("OTP is", "PIN is", "is your OTP", "verification code"). A payment that only warns "Never share your OTP" is still sent. MOVO's server still ignores codes, promos and declined payments and stores none of them.
- **The bank is a real name.** A list of the person's own banks, e-wallets and card issuers fills the prompt, so the name always belongs to one of their accounts. With no such account it reads `[BANK APP]`.
- **The prompt opens with its purpose**, for example "When I receive a notification from GCash, send its text to MOVO in the background". Taps stay on MOVO's screen, below the steps, with iOS 27 first and earlier versions after it.
- **The key note names the action**: Get Contents of URL → Headers → `[MOVO AUTHORIZATION]`. All 12 languages.
- **The key is accepted beside a typed "Bearer" or brackets**, which a generated header may already contain. The key format and device check are unchanged.

The key is still never part of a prompt. Request fields, sources, duplicate rules and installed shortcuts are unchanged. No database change.

## Checks

`src/lib/shortcutPrompts.test.js` covers all 12 prompts: conditions, opening sentence, no tap paths, bank name, length. It also reads the JSON fields out of each prompt and sends them through the real `api/log.js` handler, with a stand-in database, until a record is saved. 42 of these checks failed on the old prompts.

An If with several conditions is documented by [Apple](https://support.apple.com/guide/shortcuts/apd83dcd1b51/ios).

Not checked: Apple's generator itself. It needs a recent iPhone, so nobody has yet pasted these prompts into Describe a shortcut.

## What the person still has to do

Paste the prompt, add the trigger, replace the placeholder with **Copy key**, and choose a **Default account** in Automatic logging for cards MOVO cannot match. The iPhone app carries its own copy of the prompts, so it changes with the next build. The website changes when this is deployed.

## Rollback

Revert the commit. There is no data or migration to undo.
