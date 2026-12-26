# Production downloads, live version checks and seasonal scenery

Codex · 19 December 2026 · Base bcd5bac after #495. The owner requested two release records, deployment of merged main to movo.nasrinai.com, immediate dock tracking, plain landscapes and a launch screen independent of scenery. Draft #493 is separate.

## What changed

- Apple and Google download jobs, readiness and the seasonal iOS artifact use [two reusable records](../../store-compliance/OWNER_RELEASE.md). Both are pending for each store. The owner checks applicability, rights and declarations against private originals. Only redacted material belongs in this public repository. MOVO validates paths, dates and file hashes. This cannot prove truth or detect when a contract expires. Refresh records on material changes.
- Build authorization still depends on branch and environment rules, CI, identifiers, asset and privacy checks, valid distribution credentials, certificate verification and build history. Play history still requires a protected baseline, validated signed history or independent dispatch approval. A configured provider remains mandatory. The previous public fingerprint comparison needs resolution before Play signing. No upload key change.
- The exact-candidate signature and full evidence register apply at upload and submission. The optional TestFlight job checks Apple upload evidence and the signed register in apple-testflight before delivery. Configure its corresponding public verification key there before enabling delivery. External manual uploads need the same review and separate authorization. Anyone with artifact access may obtain a signed build before delivery review. Protect the environments and treat downloads accordingly.
- Vercel Git integration builds main. A read-only push workflow checks the public SHA, ten files, support contact and missing asset response for up to 15 minutes. Superseded checks yield to newer commits. This cannot repair a disabled domain assignment. Confirm automatic assignment on the next merge. The earlier production deployment of bcd5bac replaced 189d672 on the custom domain. Verified the live manifest and support page. No feature branch deployment to production.
- The web dock follows pointer input without restarting an easing transition, updates only changed icons and samples the final release point. Automatic seasonal scenery keeps the landscape alone. Manual backgrounds retain their separate snow option. The initial shell and session loader ignore scenery, including cached entries. Separately scheduled owner campaigns remain available.
- Retry a development server startup connection reset within the existing timeout. Once connected, every HTTP and hot reload assertion still runs.

## Verification and rollout

Local production web build, type checks and 2,511 app tests passed. Also passed 154 Node release tests, three development server checks, 19 Python tests, 12 wearable contract checks, disposable AAB signature tests and lint on four workflows. Chromium with fictitious guest data covered quick touch and mouse reversals, 440px English and 375px Arabic layouts, settlement on Transactions and landscape-only backgrounds. Inspected the rendered screens. Launch checks covered 390px and 1024px, four cached landscapes, fresh startup, owner mode, logo and reduced motion. A physical iPhone remains untested.

Check hosted CI on the exact PR head before an owner-approved merge. Verify the new production check on main. No mobile signing, delivery, submission, evidence approval or key rotation performed. If needed, revert by reviewed PR, retain pending holds and restore earlier build gates before issuing more artifacts. For an urgent web rollback, obtain approval and select the previous verified deployment in Vercel. Recheck the public SHA and support page after restoring automatic assignment.

## Visible loading placeholders on #496

Codex · 19 December 2026. The owner requested a more visible Home skeleton. Removed its 320 ms entrance fade and strengthened light and dark bars, navigation dots and card edges in the shared launch and session styles. No extra delay, repeated animation, live user data or scenery. Branded campaigns retain their own styles.

The 18 loading tests passed. Chromium and WebKit rendered and checked light and dark shells at 390 and 1024 pixels, including a contrast regression check on the card placeholder and full opacity at first paint. Inspected phone and tablet screenshots. The separate WebKit dock check also passed at 375 and 440 pixels. Await fresh CI. To undo only the visibility change, revert this follow-up through a reviewed PR.

## Classic Aries, profile holidays and Friends

Codex · 19 December 2026. Follow-up to the owner's phone screenshots on #496.

- Keep both Christmas hat settings on classic Aries, including Home. Galaxy, Plush and other zodiac artwork skip the Christmas hat. Other scheduled accessories still work in the collections. The user opt-out continues to apply.
- In **Owner Console → App experience → Holiday theme**, choose **Holiday calendar** or **Choose a theme**, select **Holiday decorations on Home profile photos**, then **Save and publish**. Clear it and save to turn it off. The optional boolean defaults off and goes through the existing owner API authorization, version checks and shared config validator. The static corner decoration uses bundled SVG and the selected holiday. No ring, uploaded art, extra image fetch or change to the underlying private photo. The preview uses an initial. No live setting changed.
- On phones, private conversations use the available viewport with a back button, a privacy shield, a compact composer and an independently scrolling message log. The tab bar returns after leaving a conversation. The keyboard and resized log preserve reading position. Neutral text focus replaces nested accent frames. Keep the existing reporting, import, transaction consent and access controls. Date formatting is reused while typing.
- A compact Summary shows only authorized sections, with a neutral loading placeholder. The initial request sets `overviewOnly` to skip the extra owner snapshot lookup when a share already exists. Editing retrieves saved choices through the existing authorized endpoint. No new persistent cache, database migration or change to accounting. Current authorization and connection checks still run, including after returning from background. Production timing was not measured.

The production web build and 2,515 tests passed locally. Checked 210 Home layouts, eight bonnet profiles and all Galaxy expressions. Chromium and WebKit passed eight Friends profiles each, including a short viewport, privacy access, transaction display, draft retention, retry and enlarged text. Inspected local renders with synthetic records. After final spacing tweaks, 86 targeted tests passed. Repeat hosted checks on this commit. A physical device and live owner settings remain outside the tests.

For rollout, confirm the app and owner console are on this revision before enabling the optional setting. Older clients ignore it. Revert by reviewed PR if needed. The existing API ignores the new request hint and still supports older clients. No change to the release holds.

### Installed web app check

Codex · 2026-12-19 · [CI run](https://github.com/nasrinaiv0/movo/actions/runs/50453641886). The installed web app fixture explicitly enables Christmas bonnets. Its Home assertion predated the owner request to keep the hat on classic Aries. The test now requires exactly one bonnet on classic Aries, one total costume and no glimmer or seasonal overlay. The Galaxy and Plush checks remain separate.

The 1edcfd2 production web build, 2,515 tests, navigation drag, season launch and 210 Home layouts passed locally. Ran the corrected PWA lifecycle test against that build in Chromium with synthetic records. Both explicit Christmas campaign layouts, offline wallet recovery, focus restoration, cross-tab draft and pending sync protection passed. Inspected the phone update dialog. This follow-up changes only tests and documentation. Reverting it would restore the obsolete assertion.
