# Cover every Galaxy costume and ten guest screens

Codex · December 14, 2026

## What changed

Test-only branch `test/galaxy-holiday-coverage` from `e672516781a16da35673bfe47f7f0bacc2ba1a02`. No app code, CI permissions, providers, database or store changes.

The Galaxy fixture checked the evergreen bonnet. Six other holidays and per-holiday selection could regress independently. `scripts/ui-qa/galaxy.cjs` now checks one correctly placed accessory on each sign and pose across all seven holidays, distinct frames within shared sheets, disabled and unrecognized IDs, and the legacy bonnet. `scripts/ui-qa/guest-screens.cjs` covers ten actual guest routes in both themes at eight widths, blocks APIs and external requests and fails on writes, browser errors or horizontal overflow. `scripts/ui-qa/README.md` gives the commands. This record and `docs/PR_PROGRESS.md` track the run.

## Evidence

Isolated Node 26.14.0, npm 11.21.3, Playwright and Chromium, synthetic guest only. Exit 0 unless specified.

- `npm ci --prefer-offline --no-audit`, `node --check` on both scripts and `git diff --check` passed. The first local Jest invocation included a nonexistent `src/lib/mascotTheme.test.js` and failed. Corrected the path list and ran `npm test -- --runInBand --runTestsByPath src/components/GalaxyMascots.test.js src/components/ChristmasBonnet.test.js src/lib/mascotWeather.test.js src/lib/mascotMood.test.js src/lib/mascotCostume.test.js src/lib/christmasBonnet.test.js` with 33 tests in six suites passing.
- `BABEL_ENV=development MOVO_UI_QA_ENTRY=galaxy node scripts/ui-qa/build.cjs`, then `node scripts/ui-qa/galaxy.cjs` passed 588 holiday portraits, evergreen, off and unknown cases, six moving scenes, angry expressions, Pisces movement, staged and confirmed feedback, tier, pause, reduced motion and seven RTL widths. Removing the first New Year accessory in a disposable fixture failed at calm portrait 1, exit 1 as expected.
- `npm run typecheck` and `CI=true GENERATE_SOURCEMAP=false npm run build` passed on the exact base. A first browser run sampled the 34 px header entrance on Cashback at 390 dark (exit 1). Early Home images also showed the loading overlay. The final test waits for the shell to detach, the known balance to appear and finite transitions to end. The original overflow tolerance remains one pixel.
- `node scripts/ui-qa/guest-screens.cjs` passed 16 profiles and wrote 160 screenshots. A disposable 120vw Cashback element failed at 320 light with 82 px overflow (exit 1). The narrow Home header still puts utilities on a second row. It needs a separate compact layout change, even though it fits horizontally.

## Review and rollback

Representative local browser captures belong in the release handoff. The tests do not prove authenticated operations, owner activation, native rendering or store eligibility. Review the independent iOS and other PR checks before merge. Revert this test-only commit to remove these checks. No production action or migration is required.
