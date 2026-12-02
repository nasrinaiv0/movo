# 2026-12-02 — Newly published development-tool advisories

## Why
- **What broke.** The dependency-advisory gate (`scripts/security/check-advisory-regression.cjs`) started failing on every pull request against `main`. Examples: #361 failed with `new affected dependency: cross-spawn`, and #367 with `http-proxy-middleware`.
- **Cause.** No PR changed dependencies. New advisories were published against packages already in the lockfile.
- **Scope.** All of them are development or build-tool packages. `npm audit --omit=dev` reports 0 vulnerabilities, so nothing ships in the app bundle.

| Package | Advisory | Severity | Fixed by override |
| --- | --- | --- | --- |
| cross-spawn | GHSA-ghv9-86vm-4v8m (Windows batch command injection) | critical | 7.1.2 |
| websocket-driver (via sockjs) | 5 advisories, < 0.8.1 | critical | 0.8.3 |
| tar (via @capacitor/cli) | 20 advisories, < 8.0.0 | high | 8.1.0 |
| ws (jsdom 7.x, webpack-dev-server 8.x) | GHSA-37g9-w4hg-h9qr | high | 7.5.14 / 8.23.1 |
| http-proxy-middleware (webpack-dev-server) | GHSA-hvp5-3mrg-q5hg | high | 2.0.12 |
| minimatch 11 (via rimraf 6) | 3 advisories | high | 11.0.10 |
| glob 14 (via rimraf 6) | GHSA-qxr8-q827-836c | moderate | 14.0.7 |
| terser | GHSA-6jpm-p5cq-9q44 | moderate | 5.51.4 |
| node-forge (selfsigned) | GHSA-w73w-hhm4-q25p | low | 1.4.4 |

## Change
- **Overrides.** New entries in `package.json` `overrides`, each scoped to the major version its parent uses. The lockfile was regenerated with npm 11.19.1, the CI version.
- **Gate.** No baseline entries were added. The gate passes again with the existing accepted baseline: 8 high, 0 critical, all dev-only.

## Compatibility checks
- **`tar` 8.** `@capacitor/cli` asks for `^7.5.3` but only calls `tar.extract({ file, cwd })`. Tar 8 keeps that CommonJS API: an extract round-trip test passed and `npx cap --version` runs.
- **`websocket-driver` 0.8.** `sockjs` asks for `^0.7.4`. The development server compiled, served `/`, and sent its hot-reload message over the `/ws` websocket.
- **Full checks.** All 287 suites (1,944 tests) pass. The strict `CI=true` build succeeds.

## Rollback
Remove the new `overrides` entries and regenerate the lockfile.
