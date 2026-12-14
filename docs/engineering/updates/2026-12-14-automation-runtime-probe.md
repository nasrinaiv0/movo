# MOVO isolated automation runtime qualification

Pre-commit record, 2026-12-14. Base: d984d7039cbce670cf8a52de3ddd5808ab74cd21.

Purpose: qualify actual PostgreSQL 17.11 / 18.7, Android API 36 with Java 21, and Apple device/simulator SDKs using only standard hosted runners in the public MOVO repository. The original candidate remains frozen off-repository; its 278 focused tests passed again. No candidate code, SQL migrations, SDK integration, or financial records are included in this branch.

Safety: exact branch ci-movo-automation-runtime-20261214; first commit explicitly disables automatic Vercel deployments for this branch. All existing workflow triggers were inspected and exclude this branch on push. No PR, merge, deployments, paid runners, artifact uploads, signing, production credentials, or production SQL. Use read-only contents permission and checkout without persisted credentials. PostgreSQL uses official image digests proven by earlier baseline CI, an unprivileged user, network none, private Unix socket, version verification and rollback assertion. SDK smoke steps typecheck synthetic sources only; do not claim full application/native/physical acceptance. The source checkout tests exact baseline blobs. Existing iPad simulator launch timed out twice; no timeout workaround is proposed here.

Acceptance: inspect all exact-head job outcomes and server versions; verify branch Vercel deployment list is empty and main/production unchanged. If any check fails, stop. Only after runtime gates pass may a later isolated integration pass run candidate fixture and full migration chain, native builds, crash-safe rotation and erasure concurrency, real payment producers and independent review. Keep release hold active.

Official references: https://docs.github.com/en/actions/reference/runners/github-hosted-runners ; https://vercel.com/docs/project-configuration/git-configuration .
