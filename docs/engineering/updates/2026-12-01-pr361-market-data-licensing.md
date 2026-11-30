# Market data rights and rollout control

## 2026-12-01 — PR #361 commercial stock-feed fail-closed gate (before commit)

- Baseline af547b9b576f5624579d01f90425890d866fdcb8: Phase 1, finance and container passed; iOS pending. Official Twelve Data commercial/personal guidance denies personal-key redistribution or third-party commercial display. An API key alone is insufficient evidence. Require explicit server-only MOVO_TWELVE_DATA_DISPLAY_APPROVED=true in addition to a configured key, default false. Keep SEC directory and native per-user Market Data BYOK path; reject redirects on licensed provider requests; add regressions for unapproved key and SEC fallback. No production env change, new provider, paid license, scraping or store publication. Approval must cover actual exchange/territory and display/redistribution scope; operator must verify contract, provider conditions and distributed SEC fair-access before enabling. Existing licensed deployments require approved configuration in a separate rollout. Fresh exact-head CI and independent review required.

Official references checked 2026-12-01:
- https://support.twelvedata.com/en/articles/5332349-commercial-and-personal-usage — individual plans do not allow commercial display or redistribution; exchange/territory permissions and redistribution agreements must be verified.
- https://www.marketdata.app/education/licensing/bring-your-own-key/ — personal BYOK design must keep each user's token and data between provider and that user's device; no shared token or redistribution. Native provider acceptance still required.
- https://www.sec.gov/search-filings/edgar-search-assistance/accessing-edgar-data — public directory, declared UA, maximum 10 requests/second; per-instance coalescing/cache is implemented, global production traffic limit remains to be validated. Not a source of current quotes.

No claim of legal clearance or free licensed global quote access. No effective legal terms changed. The deployment must preserve its existing licensed functionality by separately verifying and setting the display approval flag, not by assuming an existing key suffices.
