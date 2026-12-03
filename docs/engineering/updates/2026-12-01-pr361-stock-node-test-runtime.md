# Stock API server acceptance repair

## 2026-12-01 — PR #361 stock API test runtime (before commit)

Exact head 9213d90e503d7ab74a101a7cfdb8f02c0bced94d, Phase 1 run 46530160406 job 142241804376: five stock API tests returned 502/undefined while the unrelated retention suite passed. Server code calls native Node AbortSignal.timeout before fetch. CRA's default browser/jsdom environment does not reliably implement that API; server tests must run in Node, matching production Node 26. Use per-file Node Jest environment, preserve all original assertions, add real bounded signal and SEC fair-access header checks, restore original global fetch after tests. This is a test-environment correction, not a provider behavior change; verify with fresh exact-head CI. SEC company directory is not quotes; Twelve Data shared display remains explicitly license-gated. No production keys, activation, or merge. Independent review pending.

