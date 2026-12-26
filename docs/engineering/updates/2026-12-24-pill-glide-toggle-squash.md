# Gliding choices and squashing switches

24 December 2026 · Claude · `feat/pill-glide-toggle-squash-20261224` · merged together with the stock prices in [#523](https://github.com/nasrinaiv0/movo/pull/523)

The owner asked for a "pill glide" on all fitting buttons and a "toggle squash" on all switches.

## Pill glide

In a row of buttons with one choice, the filled pill now travels from the old choice to the new one. It gets a little longer on the way and settles without a bounce. Before, it jumped.

`usePillGlide(value)` in `src/lib/pillGlide.js` returns a ref for the row. When the choice changes, it adds one pill that copies the new button's fill, moves it under the labels, and removes it on arrival.

- The buttons keep their own styles at rest. Nothing permanent was added to any row.
- It runs when the choice changes, not on the tap. A refused choice, such as a paid range on Free, does not move.
- A second tap starts from where the pill is.
- If the row wrapped and the two choices are on different lines, the choice changes at once, as before.

| Where | Rows |
| --- | --- |
| Home and records | Money Flow ranges, Expense / Income / Transfer, While you were away (filter and type), scanned receipt type |
| Accounts | Wallet layout, card kind, account details, loyalty details |
| Planning | Plans / Limits, Subscriptions, Scheduled |
| Settings and plans | Home header style, Monthly / Annual, reward presets |
| Extras | Money lab, Widget gallery (tabs, size), spending session |
| Owner console | plan filter, measures, store trend and filter, holiday mode, work filter |

The bottom bar, chip rows and the Crypto, Stocks and Exchange selectors already glide. Colour swatches, picture tiles, lists and action buttons are left alone, because they have no pill to move.

## Toggle squash

The knob of MOVO's own switch gets wider and flatter on its way across and is its own shape again on arrival. A held knob flattens slightly. It plays once when a setting really changes, never when a page opens and never after a refused change.

The iPhone app on iOS 17.4 or later shows iOS's own switch, as the owner asked on 23 December. iOS animates that one.

## Checks

- Unit tests: the pill's path has no backward step, one pill at a time, no trace after arrival, wrapped rows, leaving the page mid-glide; the squash plays once and only for a real change.
- `scripts/ui-qa/choice-motion.cjs` holds the real animations at five moments in the built app: light, dark and Arabic, largest text at 320 px, and reduced motion. It checks that the pill and knob stay inside their rows and that nothing is left behind.
- Scheduled, the account sheets and the owner console need a plan or a sign-in, so that script does not open them. They use the same hook.
- No real phone was used.

## Privacy, data, security

None affected. No new text, request, permission or stored value.

## Rollback

Reverting the merge of #523 also takes away the stock prices. To undo only this, revert commit `4383dba7`, which stays in the history of #523. Tried on 25 December: all code goes back and the stock prices stay; git only asks what to do with this note. No data or settings change.
