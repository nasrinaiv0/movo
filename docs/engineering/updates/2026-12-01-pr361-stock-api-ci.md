# Explicit stock API acceptance

## 2026-12-01 — PR #361 explicit API regression acceptance (before commit)

- Source 9d3b203d8c0e386854c97b76ff72b0fcc6f76d45: confirmed CRA default root excludes the stock API tests; append api/stocks.test.js to the existing explicit API test invocation, preserving retention coverage. Exact-source synthetic isolated V8 checks passed for unapproved key rejection, SEC fallback, approved quote and redirect refusal option; these are not hosted Node/browser results. Fresh CI required. Preserve all existing gates; reconcile with #348 owner API gate at eventual integration. No production change.

