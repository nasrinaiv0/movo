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

## Follow-up, 2026-12-03: plans panel, dark buttons, small-screen text

Three more owner requests in the same branch.

**Upgrade MOVO panel (`components/PlanOffer.js`).** The panel now carries less text and keeps its size.
- The "MOVO" wordmark is gone.
- Each plan's price, features and fine print are pre-rendered as three stacked views in one grid cell. Only the selected view is visible; the others are `aria-hidden` and `inert`.
- Because of that, the panel's width and height no longer change when you switch plan or billing period. Measured at 390px (358×743) and at 320px with the Largest text (288×608).
- The separate PHP reference note and the "Plans & purchases" link were folded into one short fine-print line per plan: the note, the renewal or trial text, "Prices may vary by store and region." and Terms.
- Tile names no longer break mid-word ("Platinum"). The Free price stays on one row.

**Dark-theme secondary buttons.** "Allocate funds" and "Add plan" in Goals & Plans showed white text on a white button.
- Cause: the shared button rule paints `color: var(--button-ink) !important`, and dark theme sets `--button-ink` to white. That rule outranked the secondary-button colour because `:is()` takes its most specific argument.
- Fix: dark-theme `.secondary-button` now sets `--button-ink` on itself (`#14161f`, or `#3a3f4b` when disabled).
- Checked in the browser: wide and plain secondary buttons, enabled and disabled, are dark on white. Primary wide buttons are unchanged.

**Small screens read smaller text.**
- `App.css` sets `--screen-text-scale` per screen size:
  - 0.94 at 374px wide or narrower, or on portrait screens 640px tall or shorter (360×640 Androids);
  - 0.88 at 339px or narrower (iPhone SE 1st gen, 320×568).
- `lib/fontPrefs.js` (`fontScaleCss`) multiplies `--font-scale` by that factor only at the Small and Default sizes. A person who picked Large or bigger keeps that size.
- The one-time stylesheet rewrite now also turns on when the screen is small, including after a rotation or resize.
- Form fields stay at 16px or more on touch screens; checked with phone emulation at 320×568.
- Browser check: 430×932 and 375×667 are unchanged. 360×640 scales 12px text to 11.28px; 320×568 scales it to 10.56px. Largest stays 15.6px everywhere, with no horizontal scroll.

Validation: Jest 287 suites / 1,949 tests, `tsc --noEmit`, strict build. Not run: real old devices.

**Plan badges in Available plans (2026-12-03).** Each row in Plan & Usage → Available plans now starts with that plan's metallic MOVO badge: Gold for Gold, Platinum for Platinum. This is the same `PlanBadge` used on Profile and Menu. It appears both in the website list and in the app's store rows. The badge is decorative (`aria-hidden`) because the plan name is already beside it. Checked at 390px in light and dark, and at 320px with the Largest text.

**CI.** "Automated verification" failed on this branch because of the new cross-spawn advisory (`new affected dependency: cross-spawn`). That failure is not from this PR's code. The branch now merges #368 (`fix/cross-spawn-advisory-20261202`), which carries the fix. Once #368 lands on main, that merge changes nothing.
