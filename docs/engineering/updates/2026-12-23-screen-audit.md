# Screen check, hairline fields and code entry

2026-12-23 · for [#504](https://github.com/nasrinaiv0/movo/pull/504)

## What was checked

Fifty-nine steps through MOVO 2.0 (screens, sheets and pickers) were opened and photographed in a browser with made-up records. Each ran on the iPhone bundle and on the web build, in light mode, dark mode, Arabic and the largest text size. No step raised a page error or scrolled sideways. The 3D companion mode was looked at separately on eight screens.

This was a browser check. It does not show the native iPhone header, tab bar or glass, which the Apple simulator runs cover, and it is not a check on a real device.

## What was wrong and is fixed

| Where | Before | Now |
| --- | --- | --- |
| Connected Accounts | Apple always read "Not connected", even after signing in with Apple | Reads the sign-in method of the account |
| Edit profile | The phone field showed the Philippine flag for everyone | Shows the flag of the chosen country |
| Settings | Shortcuts to App Icon, Text and similar opened the top of Appearance | Open at their own section |
| Add transaction | At the largest text, and in German at any size, the Expense, Income and Transfer switch pushed the scan button off the sheet | The switch shares the width that is left |
| Cashback | A fixed height cut the total card's text at larger sizes | The card grows with its text |
| Rescue mode | The payday date ran under its calendar icon at the largest text | Fits |
| Home, dark mode | A companion message link was too dark to read | Readable |
| Arabic | The balance curve, some arrows, garden numbers and shop names were on the wrong side; one text was English | Mirrored, and translated |

## Text fields (owner, 2026-12-23)

The field being typed in had a dark 2px line along its bottom, and older screens still had 2px or 3px rings. Each now has one `.25px` hairline all round in the accent, with the faint tint it already had. A screen cannot draw less than one of its own pixels, so an iPhone shows one third of a point and an ordinary desktop screen shows a soft one-pixel line.

Search boxes and notes carry the hairline on their own box, so nothing moves. Large amounts, profile rows and the chat composer keep the tint only. Buttons and drop-down lists keep their keyboard outline, and high-contrast mode keeps its own. The owner console follows the same rule.

## Emailed code

`components/CodeField.js` is now the one code field, used by Sign in and by passcode recovery.

- One highlight glides from box to box while digits arrive.
- A refused code makes the row settle back with a red tint.
- An accepted code gathers the boxes into one circle and shows a tick for under a second (`lib/codeSuccess.js`).
- Digits read left to right in Arabic too. They were reversed before.
- It is still a single real field, so paste and the phone's code autofill work. Six boxes become up to eight if a longer code is sent.

The tick floats above the page because MOVO replaces the sign-in page the moment the account changes. It does not delay that change, takes no taps, is hidden from screen readers and removes itself. The opening logo waits for it. If MOVO has a message to show instead, such as "Could not verify your saved data", the tick goes at once. With reduced motion only a still tick appears. No sign-in, session or passcode rule changed.

The App Lock passcode stays one plain field, because it can have four to six digits.

## Checks

Results for the pushed commit are in the pull request. New tests cover the code field, the tick outliving the sign-in page, the tick not holding the account back, a refused code showing no tick, and the hairline rule. The code entry was filmed with every request answered on the test computer; no real code or account was used.

Not checked: a real iPhone or Android phone, code autofill from Messages or Mail, and a native speaker's reading of the Arabic.

## Rollback

Revert this commit. It changes no saved data, database, permission or server setting.
