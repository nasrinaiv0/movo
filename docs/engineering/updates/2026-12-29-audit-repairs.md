# MOVO audit repairs

29 December 2026 · Codex · Base c1c6db2

## App behavior

The profile screen promised browser-only storage even though publishSettings passed the fictional name, phone and location to the simulated account saver. Corrected the notice in src/screens/Profile.js and the twelve complete catalogs. The notice describes when fields can sync. No change to sync, existing accounts, local data or the backend.

Plan & Usage clipped two Platinum periods at 320px by 13px. Allow line breaks in src/App.css without changing price sources. Give unsized glass canvases zero initial dimensions in src/glass/Glass.css until the renderer sets inline sizes. The browser's default 300px canvas previously extended Wallet by 145px during initialization.

## Verification

The signed-in profile regression failed against the old copy. After correction all 104 focused profile, app and dual-pane tests passed. AppDuo waits for the actual lazy Money Lab import. Locale generation and the local production compilation passed. Inspected the corrected 320px billing sheet. The browser checks in scripts/ui-qa follow tablet columns and desktop sidebar navigation, verify the current iOS dock dimensions and measure actual hit targets and dismissal. Review the PR for complete hosted and browser results.

The SQL inventory failed on 17 unassigned files. All 51 files now have a runner. The finance workflow runs the existing plan and owner fixtures in separate disposable databases and runs six additional historical contracts immediately after the matching migrations. The two older user fixtures now populate the same synthetic subject in both JWT settings used by the local helpers. The check for assignment complements the execution logs. All 11 migration-plan checks passed locally. Historical assertions describe their own revisions. Final schema and account isolation checks remain in place. No production data or remote migrations are involved.

## Release and rollback

Revert the affected source and generated catalogs together if required. Preserve the accurate sync notice. Test-only changes require no database rollback. Verify both PostgreSQL versions, release evidence, signed-device behavior and store purchase lifecycle independently. The main simulator jobs were retried after the hosted runners failed to acquire them. This work does not authorize a merge, deployment or store submission.

## Long price follow-up

29 December · Codex · [#544](https://github.com/nasrinaiv0/movo/pull/544). At fcd1156 all 160 guest captures passed across eight widths in both themes. The store layout and navigation checks passed. Both [PostgreSQL jobs](https://github.com/nasrinaiv0/movo/actions/runs/52426254475) passed, including six historical SQL checkpoints and both independent plan and owner runners. Local Jest passed all 3,512 tests in 417 suites.

A longer synthetic display price and period fit within the dialog but crossed the tier label in five places. The new bounds assertion in scripts/ui-qa/solid-panels.cjs failed at 320px. In src/App.css let each price group move to its own line as needed, including long plan badges. All 30 updated responsive checks passed, plus four extra long-price layouts. Reviewed both regular and extended cases in screenshots. Only the browser fixture changes rendered text. Production still uses store values. The follow-up needs no data or billing rollback. Reverting the CSS alone can restore the overlap. Recheck the final hosted commit before merge.
