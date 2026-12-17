# MOVO signed AAB dispatch repair · 2026-12-17

Codex · base 91f875ce · supersedes the manual form instructions in the earlier December 17 dispatch update.

## Incident and comparison

- [November 30 release](https://github.com/nasrinaiv0/movo/actions/runs/46342869115/job/141598347608) at 9f7921e8 verified code 31. This establishes a lower bound for generated bundles only.
- #348 added independent store evidence. #363 introduced protected historical floor and timestamp checks. Both December 5 main dispatches at 463e7aa0 failed for missing floor ([32](https://github.com/nasrinaiv0/movo/actions/runs/47551044878), [35](https://github.com/nasrinaiv0/movo/actions/runs/47553232619)). [Green December 5 CI](https://github.com/nasrinaiv0/movo/actions/runs/47582374502) at 8bb66cc8 tested a disposable key and skipped release signing.
- #383 replaced Python with a Node resolver and added optional read-only edit verification. Both paths retained the 24-hour historical configuration dependency. The subsequent favicon path change tracks the PNG asset. #457 made both numbers optional, repurposed ordinary input as history plus one and left version-only requests dependent on protected configuration. [Run 49906543339](https://github.com/nasrinaiv0/movo/actions/runs/49906543339/job/153807790221) received neither number and no baseline. The reported error obscured the missing request.
- The release signature command also accepted exit status alone, which can succeed on unsigned archives. Both signing jobs now require strict verification against the configured keystore alias. A missing version fails before Gradle can use its local default.

## Operating procedure after review and merge

1. A repository administrator must configure required independent reviewers on google-play-release for the manual path without a protected baseline. At audit time GitHub reported no protection rules. Restrict deployments to reviewed main and prevent self-review. No settings changed here.
2. Check complete Play history including draft, retired and all active tracks, APKs, bundles and outstanding reservations with the Owner Console operator. Start a fresh main run with only version_code, the exact unused decimal integer above all of them. Coordinate concurrent reservations and recheck before manual upload. The workflow never uploads to Play.
3. The environment reviewer must independently verify the code shown in the run title against that history before approval. The script checks GitHub's approval record for this environment and a different user, first attempt and original dispatch age within 24 hours. This is human verification. GitHub cannot observe external Play activity. Missing review, unreadable data or bad input blocks signing. Existing protected configurations including partial or stale ones always go through the protected resolver, as do source-pinned and seasonal requests. An edit alone cannot prove complete history.
4. scripts/app-icons/play-version-preflight.cjs also checks successful main dispatches via read-only Actions access, starting with the verified legacy bound. Preserve run titles and records. Later successful runs must expose a canonical version. Deleted runs and external reservations require reviewer reconciliation. A truncated history fails closed, including the GitHub filtered search cap of 1,000 results. Before reaching that cap, checkpoint a reviewed high-water mark and scope the search to subsequent runs.
5. Store reviewers must supply the candidate-bound evidence and independent signature. The current candidate is null with all eleven Google upload reviews pending. The protected main job remains held. Neither a green PR nor approval of a version authorizes upload.

## Checks and rollback

Five regression tests failed before the repair. All 53 focused Node tests passed after it, covering workflow, version, branding, auth, launcher, badges and compliance. YAML, shell syntax and diff checks passed. A read-only history probe found 34 successful dispatches and bound 31. Test numbers do not establish actual Play eligibility.

The workflow retains the pinned source, pre-upload compliance, locked install, seasonal overlay, public auth validator, web tests and build, bundled cloud check, Capacitor sync, launcher and host policy tests, SDK 36, release Gradle/R8, com.nasrinai.movo, upload secrets, seven-day artifact and cleanup. No schema, app auth or credential changes. PR CI tests the normal build and strict disposable signing with a fictional version. Real environment inputs, seasonal artwork, approval API, independent review and signed main artifact remain unverified. Revert this commit as a unit to restore #457, retaining the release hold and reconciling any newly consumed codes before another build.
