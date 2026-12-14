# Remove legacy development server advisories

Codex · December 13, 2026

## SEC-13 · TESTED locally · No deployment

Base e672516781a16da35673bfe47f7f0bacc2ba1a02 returned exit 1 from the full `npm audit`. npm reported two high and one moderate package findings, including the transitive react-scripts report. Six underlying advisories affected webpack-dev-server (GHSA-9jgg-88mc-972h, GHSA-4v9v-hfq4-rm2v, GHSA-79cf-xcqc-c78w, GHSA-mx8g-39q3-5c79, GHSA-f5vj-f2hx-8m93 and GHSA-m28w-2pqf-7qgj) and one affected webpack-dev-middleware (GHSA-g84c-rxfj-3j2c). The production audit was already clean.

## Implementation

- `package.json` and `package-lock.json` restrict the overrides to react-scripts 5.0.1 → webpack-dev-server 5.2.6 → webpack-dev-middleware 7.4.6. The repository's lock comparison found the production graph unchanged. No blanket audit fix.
- `scripts/start-movo.cjs` adapts CRA's legacy development hooks for the locked v5 API, keeps CRA's compiler and Fast Refresh, defaults to loopback and mounts source/proxy and worker handlers after the built-in host and origin checks. The worker handler precedes the history rewrite. `README.md` documents the development default.
- `scripts/security/install-glob-compat.cjs` drops only the removed nested rimraf path from the guarded compatibility installer. The initial clean install exposed this obsolete path. An expanded smoke check then found the SPA fallback returning HTML for the development worker. Both were corrected before the full run.
- `scripts/security/dev-server.test.cjs` checks the lock and TLS configuration and exercises the live development compiler, deep links, worker JavaScript, HMR socket and clean shutdown using a synthetic loopback origin. `scripts/security/check-advisory-regression.cjs`, its test and `.github/workflows/phase1-ci.yml` enforce zero findings including previously grandfathered advisories. Historical experiment comparison remains available.

## Reproduction and acceptance

Isolated checkout with Node 26.14.0. Final run exited 0 for each step. Synthetic service configuration only. No changes to customer UI, financial data, Supabase, platform signing or hosted configuration.

| Command or check | Result |
| --- | --- |
| `npm ci --prefer-offline --no-audit` | Clean install with CI npm 11.19.1 and npm 11.21.3 |
| `node --test scripts/security/dev-server.test.cjs` | 3 passed, including the compiled server and HMR |
| `npm ls webpack-dev-server webpack-dev-middleware --all` | Single pinned versions |
| `npm run typecheck`, `npm test -- --runInBand` | 319 suites, 2,212 tests passed |
| `npm run build` with CI=true | Passed including prebuild, 298 offline resources and eight manifest files |
| `npm run audit:production`, `npm audit`, `npm audit --json`, `npm audit --omit=dev --json` | Zero reported vulnerabilities |
| `node scripts/security/check-advisory-regression.cjs AUDIT package-lock.json`, `modernization-experiment.cjs lock webpack` and `audit webpack` with before/after inputs | Passed clean-report, historical reduction and production graph checks |
| `node --test` on build-offline-worker, serve-movo and withdrawal-qr | 15 passed |
| `node --test` on check-ios-release-readiness, check-movo-release-ci, movo-release-evidence and check-app-store-rights | 30 passed |
| `node --test` on glob-legacy-compat, check-advisory-regression, proxy-compatibility and modernization-experiment | 28 passed |
| `node --test` on the five app-icon suites | 16 passed |
| `python3 -m unittest discover -s scripts -p 'test_*.py'`, `python3 scripts/test-ios-simulator-smoke.py`, `python3 scripts/test-ios-toolchain.py` | 39 + 51 + 5 passed |
| `node scripts/check-ios-release-readiness.cjs`, `npm run build:app-store` | Source check and unsigned packaging passed, 122 bundled resources |
| `node scripts/ui-qa/pwa-lifecycle.cjs` | Chromium passed offline wallet, both artwork compositions, hats, guarded refresh, focus and pending sync |
| `npm ci --omit=dev --no-audit --prefer-offline` | No react-scripts, dev server, middleware or glob installed |

## Limits and rollback

Review exact PR checks before merge. The adapter intentionally stops on changed middleware ordering. Test it again before any further CRA or server version change. A clean npm report is limited to known advisories. No signed build or release claim. Revert the toolchain and its adapter together in a reviewed PR if necessary. Keep development access isolated while resolving any reintroduced advisory.
