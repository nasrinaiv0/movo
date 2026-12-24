# One shortcut that finds the bank by itself

2026-12-24 · branch `feat/shortcut-auto-bank-20261224`

The owner asked for the shortcut to identify the bank automatically. Until now the copied prompt named one bank, so
each bank needed its own shortcut.

## What changed

- **One shortcut for every bank app.** The prompt says "any of my bank and e-wallet apps", lists the person's own, and
  sends `app = Shortcut Input › App`. The bank choice is gone from Bank notifications and Card issuer alerts. Android's
  notification rule works the same way. Bank SMS keeps the choice: a text comes from one sender.
- **The sending app decides the bank.** Order and wording are in
  [secure phone automation](../../secure-phone-automation.md#which-bank-an-alert-belongs-to).
- **One list of bank names** (`src/lib/automationInputs/banks.js`) reads both the alert and the person's accounts.

## Faults found on the way, in the live version

Each has a test that failed before the change.

| Alert | Before | Now |
| --- | --- | --- |
| MariBank app: "sent PHP 500 to GCash" | Logged to GCash | MariBank |
| GCash alert with card digits, and a Cash account | No match, because "GCash" contains "Cash" | GCash |
| Landbank, PNB, AUB and other short names | No match with an account under the full name | Their account |
| Wallet alert from the store "Maya Boutique" | Maya | The card named in the alert |
| `app` left as "bank" | UnionBank | The bank in the alert, or review |

The second row may explain some earlier alerts that failed with `account_match_required`. This was not checked against
stored alerts.

## Compatibility

- Shortcuts with one of the eight typed names compared (GCash, BPI, BDO Unibank, GoTyme Bank, UnionBank, Metrobank, Maya,
  Landbank) read as before: about 200 test messages gave the same account hint, store and reference in the live version
  and this one. The hint is part of the duplicate check. Names the earlier list did not know, such as MariBank, change on
  purpose: the payee is no longer used.
- The account chosen for spoken names, Wallet card names and app names was compared 174 times. 18 differ, all intended:
  more names find their account ("Landbank", "GCash 1234", "shopee pay"), and "Cashback Card" no longer finds Cash.
- The request fields, sources, sign-in, key format and database are unchanged. No migration.
- The container build copies the shared readers by name, so `Dockerfile.cloud-run` now includes `banks.js`.

## Checks

`src/lib/alertBank.test.js` covers the order, the wording, look-alike names and all 45 listed Philippine banks by name
and short name. `src/lib/shortcutPrompts.test.js` sends several banks through one shortcut to the real `api/log.js`
handler with a stand-in database, with and without an app name.

Not checked: a real iPhone. [Clatri](https://docs.clatri.com/en/apple-shortcuts/) and
[CashJot](https://www.cashjot.com/blog/payment-notification-expense-tracking) describe several apps in one automation, and
Clatri lists App among the notification's values. Apple's own pages were not found to say either. If App turns out to
be empty, named differently or filled with the whole alert, MOVO uses the alert's own words, the Default account, or
review. People also
[report](https://developer.apple.com/forums/thread/852334) that iOS 27.0.1 skips some notifications; MOVO cannot see those.

## What the person has to do

Wait until this is live, then copy the new prompt from movo.nasrinai.com. The iPhone app carries its own copy of the
prompts and shows the one-bank version until its next build. Switch the older one-bank shortcuts off first. Then make the
new one, add every bank app to its trigger, put the key in, and test with a small payment from two banks. Delete the old
ones once that works. If an old and the new shortcut both send
an alert, MOVO recognises the repeat only when both give the bank the same name and the alert has a reference number or
both arrive in the same minute.

## Rollback

Revert the commit. New shortcuts then still send an app name that the earlier version reads, apart from the faults above.
