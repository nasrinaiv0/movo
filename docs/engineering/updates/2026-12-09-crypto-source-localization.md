# 2026-12-09 — Reuse the existing source translation

The first full build of `10739fd3` stopped at the i18n completeness test. The new title fell back to a literal `Market data` heading absent from the translation catalog. 307 of 308 suites and 2,100 of 2,101 tests passed on that run.

`src/screens/CryptoMarket.js` now reuses the established Source translation and adds a provider name only when the server identifies one. `src/screens/CryptoMarket.test.js` verifies the source label before and after the market feed becomes unavailable. The existing screen layout and data changes in the prior commit are unaffected.

`react-scripts test --watchAll=false --runInBand --runTestsByPath src/lib/i18n.test.js src/screens/CryptoMarket.test.js` passed both suites and all 25 tests on Node 26. Deployment still needs licensed provider approval and the originally scoped release gates. Revert this commit only with an equivalent translated source label.
