# Home header and web deployment check · 2026-12-18

Codex · [fix/home-header-web-refresh](https://github.com/nasrinaiv0/movo/tree/fix/home-header-web-refresh) from [5fb00937](https://github.com/nasrinaiv0/movo/commit/5fb009377114ab6303df64b006ff548405b76a84). The separately open #489 concerns Apple delivery. Its progress register entry must be retained if both branches merge.

## Scope

Removed HomeGlimmer and its stylesheet, Home's seasonal header class, holiday greeting and header-only costume in src/screens/Home.js and src/App.css. The regular time greeting, account name, mascot, actions and chosen scenery remain. The launch experience and seasonal settings elsewhere still work. Aligned src/owner/OwnerExperience.js, src/screens/Settings.js and comments in src/lib with that boundary. No change to financial data, authentication, native signing, server APIs, storage or service-worker policy.

## Why the website looks old

At inspection, Vercel's alias and deployment lookups both mapped movo.nasrinai.com to [189d672d](https://github.com/nasrinaiv0/movo/commit/189d672de70d10a0c555cf5d22853bd748e0daa9) from #454. Both / and /index.html returned main.4d02b9fa.js. The public worker had revision 599710a39d3a0725c8d0bf2e. Main was 33 first-parent commits ahead. Its build was READY on the main branch URL. Browser cache clearing cannot change that domain assignment. No evidence established who changed the assignment or why.

Before promotion, obtain explicit owner authorization covering intervening main changes, confirm required checks and review, verify deployed commit and any release dependencies. Promote only the approved production build in Vercel. Verify the custom domain's deployment ID and SHA, compare public entry scripts and worker revision, then check an existing installation and a fresh visit. Retain guarded refresh for open drafts. Do not erase offline financial data. Check alias assignment on subsequent releases. No live change in this commit.

## Verification and rollback

The owner preview regression failed against the old glimmer. The updated OwnerStudio test, all 2,508 app tests, typecheck and optimized web compilation passed. scripts/ui-qa/home-header.cjs passed 180 Chromium layouts, including light and dark Christmas fixtures. WebKit at 390 × 844 showed the ordinary header. scripts/ui-qa/pwa-lifecycle.cjs passed the update, offline, draft protection and seasonal launch checks. Reviewed screenshots and independent source review caught the obsolete PWA bonnet assertion. scripts/ui-qa/owner-console.cjs now checks a plain Home preview separately from the holiday loading screen. The owner fixture requires a build with the example Supabase host.

Revert this scoped diff through review if the header regresses. Any production rollback requires separate authorization and verification of the target deployment. No user-data migration or cache purge is required.

## Integrating the release changes

Codex · 2026-12-18 · [#490](https://github.com/nasrinaiv0/movo/pull/490). Synced [40e47655](https://github.com/nasrinaiv0/movo/commit/40e47655) into the reviewed header change. Only the progress register conflicted. Preserved both histories and compared the application and UI test files with the reviewed head. The [original workflows](https://github.com/nasrinaiv0/movo/commit/e3e6f79358868e8bf5e274b1344eb0e261c03b1a/checks) passed. Fresh checks are required after synchronization.

Vercel still assigned movo.nasrinai.com to 189d672d when the production build for 40e47655 was ready, a gap of 35 first-parent commits. No domain changes, release dispatch or credential use. Regenerate the review worksheet against final main after the merge. The existing rollback instructions apply.
