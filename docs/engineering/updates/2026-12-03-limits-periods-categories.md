# 2026-12-03 — Spending limits by period and category; multilingual auto-categorization

Owner request: "in limits, add option for free text for others, so users can choose which categories. In add transactions, make sure that it is very accurate in any language that it auto captures what category. Add option too if the limit is daily, weekly, monthly, or yearly."

## Spending limits (Budgets → Limits)

- **Category scope.** Besides Account and Merchant, a limit can cover a category. The picker lists the 11 compact categories plus **Other (type your own)**, which opens a text field with suggestions taken from the person's own custom categories.
  - A typed name that matches a known category ("Groceries", "Other") is saved as that category's stable id.
  - Any other text is saved as written and matches records saved with the same custom category, ignoring case, accents and punctuation.
  - A compact category (`food`) covers every group and subcategory under it. A group (`pets`) or a subcategory (`transport:taxi`) covers only itself.
- **Period.** Each limit can be Daily, Weekly (Monday to Sunday, as elsewhere in MOVO), Monthly or Yearly.
  - Limits saved before periods existed have no `period` and stay monthly.
  - The amount keeps the `monthly_limit` field name, so older limits and backups need no rewrite.
  - Each period counts the current day, week, month or year from today's date, not from the month shown on Home.
- **Alerts.** Warn and over notices have period-specific wording, and their id includes the period, so each new day, week or year can alert again. Monthly ids are unchanged.
  - Built-in category names in a notice are translated with `noticeVars`.
  - Account, merchant and typed names stay as written.
- **Merchant matching** now keeps letters in every script. Before this change, non-Latin merchant names such as "이마트" folded to an empty string and never matched.

## Auto-categorization in Add transaction

`guessCategory(text, { memory })` now checks three sources in order:
1. The person's own earlier choice for the same description (`buildCategoryMemory`). This also covers automatic logs and pending reviews.
2. The existing merchant rules.
3. The new multilingual word table in `src/lib/categoryWords.js`, covering all 12 languages with matching that depends on the script.

Conflicting signals still return Needs review. "Uber Eats" is no longer read as ride-hailing. See `docs/TRANSACTION_CATEGORIES.md` §7.

## Validation

- Unit tests:
  - Category, group, subcategory and typed-text matching.
  - Each period's date range, including Monday and Sunday edges and older limits without a period.
  - Unicode merchant matching.
  - Period alert ids, wording and translated names.
  - At least four phrases per language across all 12 languages.
  - Look-alike negatives.
  - History memory.
- Full Jest suite, `tsc --noEmit` and `CI=true react-scripts build`.
- i18n catalog rebuilt with 14 new strings in all 12 languages.

No database, RLS or API change: limits remain preferences.

## Paths

`src/lib/spendingLimits.js`, `src/lib/categories.js`, `src/lib/categoryWords.js` (new), `src/lib/alerts.js`, `src/components/Budgets.js` (`SpendingLimitsSheet`), `src/components/TransactionSheet.js`, `src/screens/Notifications.js`, `src/App.js`, `src/i18n/catalog/zzzz-limits-periods-20261203.js` (new) and the regenerated locales.

## Data and security

- Limits stay in the existing `spendingLimits` preference. They gain two optional fields: `period` and `category`.
- The category memory is built in memory from the person's own records on their device. It is not stored or sent anywhere.
- No change to the database, RLS, APIs or what is sent to NasrinAI.

## Rollback

Revert the commit. Older code reads saved limits like this:
- **Category limits:** the merchant scope with an empty merchant. They show 0 spent and never alert.
- **Period limits:** treated as monthly.

Nothing needs migrating.

## Remaining release gates

- The Vercel preview has not been checked by hand.
- Word coverage in each language is a curated list, not a model. Uncommon phrasing still lands in Needs review, which is the intended safe result.
