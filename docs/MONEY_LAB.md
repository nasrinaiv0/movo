# Money lab

Open Menu → Money lab. The same sheets accept handoffs from the voice companion and from permitted widgets. The badge at the top identifies the current workspace and reporting currency. Use the existing balance eye and application lock to hide amounts. A new currency, account or session starts with fresh inputs. All calculations run on this device. The lab cannot save transactions, change plans, or initiate payments.

## Shared figures

- The signed-in workspace or guest ledger supplies available money, assets, liabilities and earmarked savings through MOVO's planning summary. Transfers and unposted entries are excluded from income and spending. Mixed-currency figures use the active conversion rates and indicate a conversion. Unusable amounts or missing exchange rates block results.
- All new inputs use the reporting currency's precision. Amounts are safe integers in minor units. Rates use integer basis points. Annual rounding and ratios use integer arithmetic. The underlying ledger and its existing two-decimal storage have not changed.
- The companion reads scheduled bills through an owner-filtered, paginated query with no scheduling RPC. Existing cancellations, payments, late fees and overdue bills take precedence over in-memory recurrence dates. A new recurring definition uses the same 31-day backfill window and original-day anchor as the SQL helper. Old one-time bills remain eligible. Incomplete pages and owner conflicts block the view. The normal Bills editor keeps its existing behavior.
- The encrypted offline cache can only reflect previously loaded records. Reconnect before acting on an estimate. The lab knows the overdue subscription currently held by MOVO and the future dates on its schedule. It does not invent intermediate missed payments. The dated bill horizon is 90 days. Beyond that, use the monthly assumptions. Newly incurred or unrecorded commitments are unknown.

## Scenarios and controls

| Tool | Access in this change | Interpretation |
| --- | --- | --- |
| Money weather | All | 7, 30 or 90 days including today. Start with available money. Add only dated income supplied by the user. Deduct known bills due through each date and additional daily spending. The daily cap is the lowest whole minor-unit allowance that fits every prefix after the reserve. A future payday cannot erase an earlier warning. |
| Purchase impact | All, with hypothetical return for paid editions | Enter cash price or confirm a local OCR suggestion. For quotes supply the monthly payment and count. First payment, down payment and fees are due today. Compare total paid to cash price. The 30-day result includes a second payment if its due date falls in that period. A selected emergency goal remains reserved unless explicitly exploring a draw. No return is assumed. |
| Time machine | Pro and Pro+ up to one year. Verified Platinum up to 30 years with adjustable inflation and sensitivity | The initial monthly figures average only active months among the last three completed calendar months. Missing figures require user input. Set the first change date and adjust income, total expenses, one-time cost and monthly savings. The monthly expense envelope includes bills. The known bill total is a floor, with arrears added once. Savings are capped by cash on hand. Reaching a goal is a milestone, and further contributions continue as savings. Values are period-end projections. |
| Digital twin | Verified Platinum, opt-in. Disabling and erasing stay available on downgrade. | Six closed months, at least three containing records. Medians set default income and expense levels. Confidence is low with fewer than five populated months, no scale, or average absolute deviation above 30% of the larger median. Six populated months at 10% or less give the highest level. Intermediate cases use medium confidence. Cash runway covers up to twelve projected month ends. No trained model, transaction copy or cloud profile is retained. |

A negative balance takes priority over weather milestones. Rain indicates a cushion at or below one fifth of starting cash after the chosen reserve. A completed selected goal gives a rainbow only when those warnings are clear. Known bills give clouds, otherwise the sky is clear. The daily cap is a total cap for additional spending, including any per-day amount entered.

The twin compares the last two active spending months with earlier active months. Recurring patterns need at least three distinct dates and an 80% interval match. These are possible patterns, never payment instructions. The profile contains opt-in, currency and optional user overrides under the encrypted per-account preferences key. Erasing it leaves the ledger and every other account intact.

## Verification

Use a clean synthetic data set. The test edition below exists only in a component fixture, with no entitlement endpoint or authenticated account. Layer the QA tooling outside the app's dependencies.

```sh
CI=true node_modules/.bin/react-scripts test --watchAll=false --runInBand 'companion/finance|companion/lab|companion/rig|companion/scope'
NODE_ENV=development MOVO_UI_QA_ENTRY=lab node scripts/ui-qa/build.cjs
OWNER_QA_CHROME=/path/to/chromium QA_OUTPUT=/tmp/movo-lab-screens node scripts/ui-qa/lab.cjs
```

Use real devices before release to check local OCR, large text, native sheet dismissal, screen readers, low power, lock and account changes while the camera is open. Exercise the read-only queries against the isolated database before production use. No additional Apple capability, credential, migration or store product is needed to display the free tools.
