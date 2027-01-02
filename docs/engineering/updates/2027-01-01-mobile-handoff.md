# MOVO mobile handoff verification

1–2 January 2027 UTC · Codex · [Handoff branch](https://github.com/nasrinaiv0/movo/tree/docs/mobile-handoff-20270101) · [PR #555](https://github.com/nasrinaiv0/movo/pull/555)

## Scope

The owner asked for the iOS Home and controls follow-up and an updated handoff. The [mobile handoff](../handovers/2027-01-01-mobile.md) separates the signed releases, current main and the three reviews. It lists the next owner actions for widgets, the App Review response and subscription testing. The root `README.md`, `AGENTS.md`, `CLAUDE.md`, `MEMORY.md` and the two older handoffs link to it. `MEMORY.md` records how to distinguish an unassigned Mac from a test failure and how to check the Menu overlay. The older timeline and technical notes remain available. The central register is `docs/PR_PROGRESS.md`.

## Evidence checked

- Both [Phase 1](https://github.com/nasrinaiv0/movo/actions/runs/53222724879) and [PostgreSQL isolation](https://github.com/nasrinaiv0/movo/actions/runs/53222724880) passed on the first handoff commit [016780d](https://github.com/nasrinaiv0/movo/commit/016780d068f9b60fd451326e14373250a45a7b0a). Check [PR #555](https://github.com/nasrinaiv0/movo/pull/555/checks) for the result after this update.
- [Main after #551](https://github.com/nasrinaiv0/movo/commit/7daaa4cc73e84ef524352ca80d2f6311a65080c1) and the heads of [#552](https://github.com/nasrinaiv0/movo/pull/552), [#553](https://github.com/nasrinaiv0/movo/pull/553) and [#554](https://github.com/nasrinaiv0/movo/pull/554) are recorded with their own workflow links. A successful PR check cannot authorize delivery of a different commit.
- On a disposable copy, compared 4,851 files with the three source commits and verified all additions in their shared progress log. The combined production web build passed type checking, translations, 20 Node tests and 3,599 Jest tests in 422 suites. It prepared 341 offline resources. This was a local build without a release identifier.
- Rechecked the same combined sources against their Git contents before running `node scripts/build-app-store.cjs` in a separate temporary directory. No differences were found. Public API routing, compilation and the App Store asset checks passed. The unsigned web output contained 368 files. Neither a signed IPA nor a store decision is produced by that check.
- The combined Android fixture passed light and dark refraction, input, reduced motion, quick actions, tap, slide, cancellation and keyboard tests. In this local run the next frame followed tab release by a median of 44 ms at 412 px and 129 ms at 360 px. The separate before and after comparison in [the Android report](https://github.com/nasrinaiv0/movo/blob/bb127b3763533d37f2faca04ef39b78a41e5fb9f/docs/engineering/updates/2027-01-01-android-glass-response.md) illustrates the variation between runs. Device timing is still open.
- Checked the launcher kit against the files in #552. The two store PNGs matched the originals byte for byte. The offline icon studio passed its control and export checks on both Chromium and WebKit.
- On [b1c058a](https://github.com/nasrinaiv0/movo/commit/b1c058a838fe0df8d13626f32833a8efb2bd4202), the production web build passed all 3,593 app tests. The two browsers passed 16 scenarios covering the Home balance, privacy, month, transaction entry, appearance, billing cycle and legal pages. The [native simulator run](https://github.com/nasrinaiv0/movo/actions/runs/53186839616) exercises a guest profile. The screenshots were inspected separately because a switch can draw over Menu while taps still work.
- The [Apple delivery check](https://github.com/nasrinaiv0/movo/actions/runs/52833432046/job/163554628716) stopped on export compliance. The [subsequent Apple check](https://github.com/nasrinaiv0/movo/actions/runs/52856608462/job/163627381751) established eligibility and beta testing, while the listing remained rejected at that check. The [Android workflow](https://github.com/nasrinaiv0/movo/actions/runs/52833283430) produced a download. Check the store consoles for current publication state.
- Confirmed the 74 tracked SQL files and the 72 recorded Supabase entries against the read-only audit. The four files without separate entries and the limits on verifying historical data changes are listed in the handoff. No customer records were inspected.
- The first documentation patch touched the same log entry as the icon work. Moving it to its own section preserved both entries. Local three-way comparisons of the two shared files, `README.md` and `docs/PR_PROGRESS.md`, yielded identical results for all 24 branch orders. These checks changed no branches.
- Checked the nine Markdown files for changed links, named sections and table formatting. The portable handoff showed seven test captures, including iPad, and two earlier Menu comparisons offline in WebKit and Chromium. All eight widths from 320 to 1120 px passed. The section links and comparison controls worked without JavaScript or external requests.

## iPhone screenshot review

The [first iPhone job](https://github.com/nasrinaiv0/movo/actions/runs/53124059494/job/164505664404) passed before the overlap was caught visually. With the change in [ControlGlass.swift](https://github.com/nasrinaiv0/movo/blob/b1c058a838fe0df8d13626f32833a8efb2bd4202/ios/App/App/ControlGlass.swift), the [new iPhone 17 job](https://github.com/nasrinaiv0/movo/actions/runs/53186839616/job/164702940662) passed all 11 tests. The job used Xcode 27.3 (27C47) and the iOS 27.3 SDK, with the app targeting iOS 15. The iPhone 17 simulator ran iOS 27.2. All three archived web manifests matched the test merge and one another across 70 files. The Home card, month button and greeting are visible. In-App Alerts changed and restored. The Menu symbol remains visible when Appearance and Settings scroll under the dock.

For each screenshot, the table counts how many of the four small squares of the selected Menu icon were visible. The glass settings screen was the unobstructed reference.

| iPhone 17 capture | Before · d5bd1eb | After · b1c058a |
| --- | ---: | ---: |
| Appearance, glass | 4 of 4 | 4 of 4 |
| Appearance, text size | 1 of 4 | 4 of 4 |
| In-App Alerts turned off | 1 of 4 | 4 of 4 |
| In-App Alerts restored | 1 of 4 | 4 of 4 |

The comparison uses the 1206 × 2622 px iPhone captures. At 3× scale, sample a 4 pt square around each combination of x = 336 or 347 and y = 823.5 or 834 pt. A square counted when at least 80% of the pixels matched the green icon in this light test theme (green minus red above 53, green minus blue above 22 and green below 180 on an 8-bit scale). All four areas matched completely in each new capture. This check applies only to that simulator, layout and theme.

The first [iPad job](https://github.com/nasrinaiv0/movo/actions/runs/53186839616/job/164716645758) waited 15 minutes without a runner and executed zero steps. The required check correctly blocked. Only the [iPad job](https://github.com/nasrinaiv0/movo/actions/runs/53186839616/job/164814308022) was retried on 2 January. No test requirement changed.

### iPad verification

The [simulator workflow](https://github.com/nasrinaiv0/movo/actions/runs/53186839616) finished successfully at 01:01 UTC. The iPad (A16) used iOS 27.2 with a build from Xcode 27.3 and the 27.3 SDK. Ten tests passed with no failures. `testPosesOffDuo` explicitly skips iPad because the test checks phone geometry in landscape. The iPhone job passed all 11 tests. The optional branding job was skipped.

Verified the iPad archive `movo-ipad-duo-simulator-smoke` (artifact 18436426152) against GitHub’s SHA-256, `807911873da5cdb31d244f8f66ed33d0708c09128c180a9bcc901a6997ef4935`. Its 70-file web manifest identifies the tested merge `6c47699`. The Appearance, expanded Menu and Settings captures show the right navigation rail clear of native switches and sliders. GitHub lists 9 January 2027 as the archive expiry date.

All 31 pull request workflows passed across the recorded mobile commits. That count excludes the documentation review and main. The first signed builds with these changes still require review, merge, fresh checks and owner action.

## Store readiness on clean main

On 2 January, Codex ran MOVO's local store checks in temporary clean checkouts of [7daaa4c](https://github.com/nasrinaiv0/movo/commit/7daaa4cc73e84ef524352ca80d2f6311a65080c1). Neither the application branches nor the handoff branch were included. Both checkouts stayed clean and were removed after testing. No signed build or external store request was made in these checks.

| Local check | Result | Interpretation |
| --- | --- | --- |
| `--lint`, `apple build`, `google build` | Passed | Metadata and build preparation checks passed. |
| `apple testflight-eligible` | Passed | Source and disclosure checks passed. Check the signed IPA separately. |
| `apple upload` | Held | Check the source, eight shared records, Apple privacy and export, and Apple store setup. |
| `apple submission` | Held | Also verify signed device and live backend results and the Apple purchase lifecycle. |
| `google upload` | Held | Check the source, eight shared records and two Google setup records. |
| `google submission` | Held | Also verify the device and backend, purchase lifecycle and Android and Wear records. |

Run each check using `node scripts/check-store-compliance.cjs` followed by the arguments above. The [Phase 1 draft](https://github.com/nasrinaiv0/movo/actions/runs/53020121353) and `--fingerprint` both returned `f48fc82789fe08cdc9b86b080963830805f43b44d0f1853cf11147764e351d1c` for this commit. The existing register begins with `64e4ec1`. The draft has 17 pending entries by design. The existing Apple owner note applies to 1.0.20. The public review check evaluates each record separately.

### Apple listing and asset checks

The web bundle built with `node scripts/build-app-store.cjs` compiled successfully and passed MOVO’s asset packaging check. The separate public distribution checks reported the following holds.

- `node scripts/apple-release/preflight.cjs --delivery-readiness` flagged both the candidate register and the Apple rights and listing register.
- `node scripts/check-app-store-rights.cjs --upload` flagged the name and trademark, original assets and licenses, the single app record, and store metadata and screenshots.
- `node scripts/check-app-store-rights.cjs --submission` also requires signed-device and live backend verification.

The five Apple entries have owner approval for an earlier build. These results identify evidence needed for the new candidate. They do not establish a rights violation or a new rejection from Apple.

Most Markdown changes affect the fingerprint. Of the tracked files, only `docs/store-compliance/evidence.json`, files under `docs/store-compliance/evidence/` and `docs/PR_PROGRESS.md` are excluded. Recalculate after merging the intended changes. Keep the previous approvals and review applicable evidence for the new candidate. This work changed no approval, evidence status, rights record or gate.

## Remaining gates and rollback

Use the PR to track documentation checks. Independent review, owner approval, the merged main checks, physical device tests, new signed builds, billing verification and store decisions remain separate. This update changes documentation only. It makes no data, schema, API, access, signing, deployment or distribution change. To roll back the documentation, revert the changes from #555 while preserving subsequent progress entries. App behavior is unchanged.
