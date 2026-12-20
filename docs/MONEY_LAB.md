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

## Garden, goals, rescue and review

These tools are available to free accounts and work in the guest workspace. Private settings use the existing encrypted, owner-scoped device vault. Switching to a different account, changing the reporting currency or locking the app invalidates the current sheet. A new device cannot reconstruct local check-ins, milestone assumptions or the garden's highest score from a ledger alone.

### Garden

Trees reflect funded goals and positive net income in up to twelve closed months. Completed targets add up to three houses. Pick an emergency savings goal to grow the shelter. A recorded reduction from a loan's initial principal restores part of the landscape. A flower requires spending in a budgeted category and no breached current limits in that closed month. The current limits are applied retrospectively. The high-water counts recorded when you visit protect earlier achievements on that device. Six decorations can be shown or hidden as they unlock. Garden day and night follow local time and seasons use northern calendar months. Platinum adds season and light controls. The brook runs locally after a tap and stops when the scene becomes inactive.

### Life goals map

Select an existing goal or plan to add a milestone type, a dependency and a monthly contribution range. The amount saved and target for a linked record are always read from MOVO. A custom milestone is a private illustration with its own amounts. Twelve milestone types are supported. The earliest finish uses the maximum monthly contribution along each dependency. The latest finish and required monthly amount use the minimum. Deposits begin on the next monthly anniversary, or one month after the preceding goal is complete. No return is assumed. Missing dependencies, empty contributions, passed deadlines and dates beyond the 100-year limit can leave a result unavailable. Circular dependencies are rejected.

### Rescue mode

The weather screen can suggest this free tool when commitments threaten the available balance. Pin essential payments, add a daily essentials amount, set a reserve, or include a dated payday. Compare a possible extra debt payment today. Only future, unpinned renewals can be excluded in a scenario. Nothing is paid, cancelled, reordered in the ledger or withdrawn. A selected emergency goal illustrates how much of a reserve gap it could cover. The separate debt calculator uses the supplied principal, nominal APR divided by twelve and a monthly payment. It rounds each month's interest to currency precision, assumes no fees and stops after 600 months.

### Monthly review

Pick this month or any of the last twelve. A partial month compares with the same number of days in the previous month, capped at its end. A completed month compares with the full preceding month. Net cash flow is posted income less expenses. The savings rate divides that difference by income and stays unavailable without income. Weekends are Saturday and Sunday in the active calendar. The review groups expenses by merchant and category, flags expenses at least three times their category's median from at least four earlier expenses in the six previous months, and estimates recurring merchant intervals. Only linked MOVO subscription payment references contribute to the subscription comparison. The report uses current budget limits.

A net worth comparison needs dated check-ins in the same currency. Today's net worth is the live planning figure. Save or replace a dated check-in while online, or erase that currency's check-ins. The device retains up to 120 aggregated check-ins per workspace. Optional local narration covers only the period and summary totals. If no local voice is available, narration stops.

After confirmation, export uses a separate text-only browser document or the iOS or Android print dialog. The destination may see sensitive merchant names and amounts. Choose a private destination. The OS owns any print spool and saved PDF. The app never stores the exported file. Long reports fail as a whole above 3,000 rows, 800 UTF-16 units per field or 240,000 units total. Verify pagination, accessibility and cancellation on target devices before release.

## Verification

Use a clean synthetic data set. The test edition below exists only in a component fixture, with no entitlement endpoint or authenticated account. Layer the QA tooling outside the app's dependencies.

```sh
CI=true node_modules/.bin/react-scripts test --watchAll=false --runInBand 'companion/finance|companion/lab|companion/rig|companion/scope'
NODE_ENV=development MOVO_UI_QA_ENTRY=lab node scripts/ui-qa/build.cjs
OWNER_QA_CHROME=/path/to/chromium QA_OUTPUT=/tmp/movo-lab-screens node scripts/ui-qa/lab.cjs
```

Use real devices before release to check local OCR, large text, native sheet dismissal, screen readers, low power, lock and account changes while the camera is open. Exercise the read-only queries against the isolated database before production use. No additional Apple capability, credential, migration or store product is needed to display the free tools.
