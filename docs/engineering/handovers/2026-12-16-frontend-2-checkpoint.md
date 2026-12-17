# MOVO Frontend 2.0 implementation checkpoint

December 16, 2026 UTC · Codex · Draft work derived from [#439](https://github.com/nasrinaiv0/movo/pull/439). Read alongside [the implementation handover](MOVO_FRONTEND_2_0_IMPLEMENTATION.md). No production action. No release recommendation.

## Branches and verified scope

The isolated test source began on 4f8cf2c6. Main later advanced to 91f875ce via #457, affecting the Android manual workflow, its tests and documentation. #458 absorbed that change and preserved both progress entries. #456 has a separate conflict and belongs to the guide workstream. No PR has been merged by this checkpoint.

| Audit | Branch and evidence | Tested scope | Outstanding |
| --- | --- | --- | --- |
| FE-001, FE-006 | [#458](https://github.com/nasrinaiv0/movo/pull/458) fix/compact-adaptive-home-header · [screens](https://github.com/nasrinaiv0/movo/tree/060bd949/docs/engineering/updates/evidence/2026-12-16-header) | 180 Chromium layouts with #462. Header at 320px reduced from 130px to 82px. Edge glimmer replaces swinging ornaments only on Home and the Home preview. Preserves splash, costumes and user settings. | Wider design tokens and motion audit. Check contrast beyond winter, full-size fonts and devices. |
| FE-004 | [#459](https://github.com/nasrinaiv0/movo/pull/459) fix/readable-nasrinai-chat · [screens](https://github.com/nasrinaiv0/movo/tree/37502153/docs/engineering/updates/evidence/2026-12-16-chat) | 50 chat tests and 26 Chromium checks including a simulated overlay keyboard and preserving drafts. | Real keyboards, device Back and cross-thread cloud testing. |
| FE-005 | [#460](https://github.com/nasrinaiv0/movo/pull/460) ui/adaptive-market-quotes · [screens](https://github.com/nasrinaiv0/movo/tree/1da0965d/docs/engineering/updates/evidence/2026-12-16-markets) | 25 market tests. 40 Chromium checks with intercepted data. Corrected translation failures seen in GitHub run 49891185913, locally passed catalog tests. | Confirm fresh CI and licensed provider data separately. |
| FE-009 | [#461](https://github.com/nasrinaiv0/movo/pull/461) ui/owner-console-density · [screens](https://github.com/nasrinaiv0/movo/tree/c157cd62/docs/engineering/updates/evidence/2026-12-16-owner) | 17 tests and synthetic owner browser checks spanning 16 modules, five widths, RTL and light/dark. | Real device and approved owner sign-in verification. No change to grant authority. |
| FE-006 | [#462](https://github.com/nasrinaiv0/movo/pull/462) ui/refined-season-landscapes · [artwork](https://github.com/nasrinaiv0/movo/tree/c4b626da/docs/engineering/updates/evidence/2026-12-16-landscapes) | Four local SVGs, 10,386–10,718 URL characters each. 331 suites, 2,387 tests and production build passed on isolated source after removing unrelated header files from the test checkout. | Full animated mascot, battery, GPU and physical contrast profiles. |
| §7 | [#463](https://github.com/nasrinaiv0/movo/pull/463) feat/movo-frontend-2 · [screens](../updates/evidence/2026-12-16-briefing/) | Local renewal, limit and savings actions. Session-only cadence, snooze, dismiss and completion. Owner checks after storage acknowledgement and before presentation. Hidden financial alert bodies. | Language review, hosted identity transitions and opt-in usability feedback. No new data collection or remote scheduling. |

## Integration and review

Independent static code review covered the six feature branches. The reviewers identified the RTL and contrast issues, overlay keyboard space, thread reset, private watchlists, position focus, account switch timing, notification masking and quiet hours. Corrections and focused tests are recorded in the dated updates. There has been no Claude design sign-off, independent release approval or physical-device certification. Claude owns outstanding visual review. Codex owns reconciliation and runtime tests.

The local combined fixture copied the six source diffs, resolving shared App.css and OwnerStudio.test.js by three-way merge. The ten-suite smoke set passed 158 tests. An added same-day completion assertion initially moved the simulated calendar back a day, causing one failure. After correcting the fixture, 333 suites and 2,418 tests passed. The subsequent briefing focus adjustment is verified separately. Existing React act and timer warnings remain. Do not add overlapping test counts together. These measurements are local, not evidence for a signed binary or the precise GitHub merge SHA.

With Node 26, 10,000 synthetic renewal dates cycling from Dec 16 to Dec 23 returned one nearest action. Fifty measured calls to candidatesFor and rankInsights after five warmups took 14.01ms median and 36.73ms p95 on the shared runner. This does not measure the transaction list or mobile frame rates.

## Remaining acceptance work

FE-002 overlay orchestration, FE-003 automation setup geometry, FE-007 startup profiling and FE-008 large-ledger accessibility are outstanding. FE-001 and FE-006 are partial. Complete the full screen matrix including Wallet, Transactions and Friends, contrast, accessibility, WebKit, native foldables, iPhone and Android. Verify each candidate from current main including CI, data isolation and offline coverage. Keep release approval and rollback gates intact. Revert affected source commits if necessary and retain the historical register. Never clear user records.

## Combined build and presentation follow-up

The second combined npm run build exited 0 with 333 suites, 2,418 Jest tests, TypeScript, compilation and 299 offline resources. Gzip for initial JS/CSS was 547.20/134.67 kB versus 545.18/134.16 kB on 4f8cf2c6. The local combined fixture has no production stamp. CSS, absolute bytes and device paint cost must be rechecked on the approved candidate.

After the combined build, isolated briefing screenshots identified an initial scroll to the bottom caused by autofocus. Removed that autofocus to let Sheet handle initial focus and moved keyboard focus to the next available control after snooze or dismissal. The first follow-up test run failed translation extraction of a CSS selector. Replaced that selector and reran all 100 tests in four suites successfully. Both baseline and updated fixture runs passed eight layouts each, including the 320px guest-sized viewport. These are isolated React components with synthetic inputs. No billing entitlement or owner session was used. Run final integrated CI on the pushed head before approval.
