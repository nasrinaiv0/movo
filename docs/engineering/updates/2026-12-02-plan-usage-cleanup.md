# 2026-12-02 — Plan & Usage: less text, cleaner layout

## Owner request
The owner shared a screenshot of Plan & Usage and asked: "fix the UI of this and make it less text and more clean and organized."

## Changes (`src/screens/Settings.js`, `src/App.css` final block)
- **Usage.** The four large tiles become one compact card of "value label" pairs, two by two. Long labels and translations wrap instead of being cut off.
- **Plans on the website.** The four price cells become one row per plan, with both prices (monthly and annual) on the right. The plan you have is marked "Current plan".
- **Plans in the apps.** The iPhone and Android apps keep one row per product, because each product needs its own Subscribe / Try again button. Store behaviour is unchanged.
- **Notes.**
  - "Reference or last store prices. Confirm local pricing and taxes before subscribing." becomes "Prices may vary by store and region."
  - The two-sentence billing note becomes one line: "Billed by Apple or Google. Cancel anytime in your store account." in the apps, and "Subscribe in the MOVO iOS or Android app." on the website.
- **Free plan.** The second line "On this device" is no longer repeated under the plan name, because the mode pill already says it. The pill wraps instead of truncating at large text sizes.
- **Unchanged.** Restore purchases and Manage subscription are still always shown (owner rule, 2026-11-12). The current-plan card and the main button are unchanged.
- **Translations.** Two new strings in all 12 languages (`src/i18n/catalog/zzzz-plan-usage-cleanup-20261202.js`); locales regenerated.

## Tests
- **Updated.** `PlanUsageSheet.test.js` adds two tests: the website layout (one row per plan, both prices, current-plan badge, short notes) and the app billing note with 4 product buttons. The suite has 9 tests; `App.test.js` and the Settings tests pass.
- **Browser check.** The production build was checked in Chromium:
  - dark and light mode, 390 px;
  - dark mode, 320 px, largest text.

  No element overflows the sheet and there are no page errors.

## Data, security, compatibility
UI and copy only: no data, API, store or entitlement change.

## Rollback
Revert this PR.
