# MOVO mobile handoff verification

1–2 January 2027 UTC · Codex · [Handoff branch](https://github.com/nasrinaiv0/movo/tree/docs/mobile-handoff-20270101)

## Scope

The owner asked for the iOS Home and controls follow-up and an updated handoff. The [mobile handoff](../handovers/2027-01-01-mobile.md) separates the signed releases, current main and the three reviews. It lists the next owner actions for widgets, the App Review response and subscription testing. The root `README.md`, `AGENTS.md`, `CLAUDE.md`, `MEMORY.md` and the two older handoffs link to it. `MEMORY.md` records how to distinguish an unassigned Mac from a test failure and how to check the Menu overlay. The older timeline and technical notes remain available. The central register is `docs/PR_PROGRESS.md`.

## Evidence checked

- [Main after #551](https://github.com/nasrinaiv0/movo/commit/7daaa4cc73e84ef524352ca80d2f6311a65080c1) and the heads of [#552](https://github.com/nasrinaiv0/movo/pull/552), [#553](https://github.com/nasrinaiv0/movo/pull/553) and [#554](https://github.com/nasrinaiv0/movo/pull/554) are recorded with their own workflow links. A successful PR check cannot authorize delivery of a different commit.
- On a disposable copy, compared 4,851 files with the three source commits and verified all additions in their shared progress log. The combined production web build passed type checking, translations, 20 Node tests and 3,599 Jest tests in 422 suites. It prepared 341 offline resources. This was a local build without a release identifier.
- The combined Android fixture passed light and dark refraction, input, reduced motion, quick actions, tap, slide, cancellation and keyboard tests. In this local run the next frame followed tab release by a median of 44 ms at 412 px and 129 ms at 360 px. The separate before and after comparison in [the Android report](https://github.com/nasrinaiv0/movo/blob/bb127b3763533d37f2faca04ef39b78a41e5fb9f/docs/engineering/updates/2027-01-01-android-glass-response.md) illustrates the variation between runs. Device timing is still open.
- Checked the launcher kit against the files in #552. The two store PNGs matched the originals byte for byte. The offline icon studio passed its control and export checks on both Chromium and WebKit.
- On [b1c058a](https://github.com/nasrinaiv0/movo/commit/b1c058a838fe0df8d13626f32833a8efb2bd4202), the production web build passed all 3,593 app tests. The two browsers passed 16 scenarios covering the Home balance, privacy, month, transaction entry, appearance, billing cycle and legal pages. The [native simulator run](https://github.com/nasrinaiv0/movo/actions/runs/53186839616) exercises a guest profile. The screenshots were inspected separately because a switch can draw over Menu while taps still work.
- The [Apple delivery check](https://github.com/nasrinaiv0/movo/actions/runs/52833432046/job/163554628716) stopped on export compliance. The [subsequent Apple check](https://github.com/nasrinaiv0/movo/actions/runs/52856608462/job/163627381751) established eligibility and beta testing, while the listing remained rejected at that check. The [Android workflow](https://github.com/nasrinaiv0/movo/actions/runs/52833283430) produced a download. Check the store consoles for current publication state.
- Confirmed the 74 tracked SQL files and the 72 recorded Supabase entries against the read-only audit. The four files without separate entries and the limits on verifying historical data changes are listed in the handoff. No customer records were inspected.
- The first documentation patch touched the same log entry as the icon work. Moving it to its own section preserved both entries. Local three-way comparisons of the two shared files, `README.md` and `docs/PR_PROGRESS.md`, yielded identical results for all 24 branch orders. These checks changed no branches.
- Checked the nine Markdown files for changed links, named sections and table formatting. The portable handoff showed six test captures offline in WebKit and Chromium at eight widths from 320 to 1120 px. No external requests were needed to view them.

## iPhone screenshot review

The [first iPhone job](https://github.com/nasrinaiv0/movo/actions/runs/53124059494/job/164505664404) passed before the overlap was caught visually. With the change in [ControlGlass.swift](https://github.com/nasrinaiv0/movo/blob/b1c058a838fe0df8d13626f32833a8efb2bd4202/ios/App/App/ControlGlass.swift), the [new iPhone 17 job](https://github.com/nasrinaiv0/movo/actions/runs/53186839616/job/164702940662) passed all 11 tests. The Home card, month button and greeting are visible. In-App Alerts changed and restored. The Menu symbol remains visible when Appearance and Settings scroll under the dock.

For each screenshot, the table counts how many of the four small squares of the selected Menu icon were visible. The glass settings screen was the unobstructed reference.

| iPhone 17 capture | Before · d5bd1eb | After · b1c058a |
| --- | ---: | ---: |
| Appearance, glass | 4 of 4 | 4 of 4 |
| Appearance, text size | 1 of 4 | 4 of 4 |
| In-App Alerts turned off | 1 of 4 | 4 of 4 |
| In-App Alerts restored | 1 of 4 | 4 of 4 |

The comparison uses the 1206 × 2622 px iPhone captures. At 3× scale, sample a 4 pt square around each combination of x = 336 or 347 and y = 823.5 or 834 pt. A square counted when at least 80% of the pixels matched the green icon in this light test theme. All four areas matched completely in each new capture. This check applies only to that simulator, layout and theme.

The first [iPad job](https://github.com/nasrinaiv0/movo/actions/runs/53186839616/job/164716645758) waited 15 minutes without a runner and executed zero steps. The required check correctly blocked. Only the [iPad job](https://github.com/nasrinaiv0/movo/actions/runs/53186839616/job/164814308022) was retried on 2 January. No test requirement changed.

## Remaining gates and rollback

Use the PR to track documentation checks. Independent review, owner approval, the merged main checks, physical device tests, new signed builds, billing verification and store decisions remain separate. This update changes documentation only. It makes no data, schema, API, access, signing, deployment or distribution change. Revert this documentation commit to restore the previous pointers and register without affecting app behavior.
