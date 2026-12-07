# Ledger-aligned amount validation

Date 2026-12-07. Follow-up to the independent review of 2026-12-07 (financial findings #5–#8), owner-granted.

`positiveMoney` in `src/lib/moneyMath.js` rounds with the existing string-exponent rule and returns NaN for amounts that round to zero or reach the ledger CHECK bound (amount < 90071992547409.91, cents a safe integer). `createTransaction`, `updateTransaction`, the budget-limit builder (`src/lib/financeRepository.js`) and scheduled-transaction validation (`src/lib/scheduledTransactions.js`) use it in place of `Math.round(n*100)/100` and the 1e16/1e17 ceilings, so the client rejects exactly what the server rejects.

Addresses #5, #7 and the client side of #6. #8 is reduced only: a JavaScript Number cannot hold exact cents near 9e13. #1–#3 (atomic scheduled log) are separate work.

Validation: new moneyMath tests; strict build, typecheck and all Jest suites. No schema, RLS or API change. Revert the commit to roll back.
