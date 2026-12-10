# Startup and web release in the Owner Console

2026-12-10 UTC · Codex · Base `ef6e90befa9c71e7e288f7dd1e20971a114b4af5`

App Experience opens with shortcuts to loading screen settings, mascot hats, and web release. The loading screen card offers a full-screen preview in either theme using the same startup component, viewport rules, and bundled Christmas artwork as MOVO. Publishing either startup setting uses its existing versioned owner API. Refreshing after publishing one setting preserves an unsaved draft in the other card.

The owner-only release check reads the live release manifest, checks both artwork response types, and finds preview and verification records for the current `main` commit using public GitHub metadata. Fixed upstream URLs and the existing owner allowlist and MFA protect the read path. The panel reports unavailable evidence explicitly. Vercel keeps its Preview authentication, and GitHub records independent approval. The workflow accepts an immutable Preview URL as a convenience alongside a deployment ID. It checks the returned URL against Vercel metadata and retains the exact SHA, project, preview target, repository, alias, and served-file checks. Promotion remains a separate owner decision applied to the independently verified production artifact.

No migration or release service credential is required. Reverting this change removes the console panel and URL input option. The original owner settings and deployment-ID verification path continue to work.

The 29 focused owner tests, 15 release contract tests, and full Node 26 production build with 2,112 Jest tests passed. The loopback Chromium fixture verified the full-screen artwork at 390, 768, and 1440 pixels, theme switching, keyboard dismissal and focus restoration, mascot hats, and the release links with fictional owner data. The mascot bonnet acceptance suite passed all eight light and dark viewport profiles. A read-only check against public MOVO metadata found the exact current preview, no verification run for that SHA, and HTML fallback at the live artwork URLs. The check used the configured Cloud network proxy. Hosted checks and independent approval are required for the PR.

The first mobile dark render showed that the shared form label rule overrode the release panel’s text color. The release card now uses the console’s theme text color for those labels. The comparison status reports whether the observed live commit matches `main`.
