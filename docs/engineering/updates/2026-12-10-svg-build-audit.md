# Repair the SVG build dependency audit

2026-12-10 UTC · Codex · Base `cf3287a62913b3e9d046d60a178ada12a2af1e94`

A fresh full dependency audit of the release commit reported 16 affected development packages. The unchanged regression gate first rejected `css-minimizer-webpack-plugin`. The new audit paths trace through cssnano and PostCSS SVG optimization to the CSS selector parser. The older React SVG loader also depended on SVGO 1 and its vulnerable selector chain. The production dependency audit reported no advisories.

Use the existing SVGR 6.5.1 and SVGO 2.8.4 compatibility candidate as the starting point. Pin patched `css-what` 8.1.0 under `css-select` 4.3.0 on the Node 26 build toolchain. Regenerate the npm lockfile and verify equality of all 163 production package entries. The fresh audit passes the existing regression gate with three previously recorded development findings. The production dependency audit remains clear. The gate and advisory baseline are unchanged.

Extend the existing SVG compatibility test to check PostCSS SVG optimization preserves the intended color and Webpack's diagnostic renderer still formats an error with the patched parser. A clean install from the lockfile and all 18 focused assertions passed. The Node 26 production build passed all 13 prebuild Node tests, typecheck, 2,110 Jest tests in 309 suites, production compilation, and offline worker generation.

This change affects the build toolchain. The app and its Christmas artwork and mascot settings remain part of the existing source. No API, database, owner configuration, or production permission changes are required. Reverting the patch restores the prior toolchain and reintroduces the confirmed advisory gate failure. Review the exact PR head and build a fresh candidate from protected `main` after approval. The previous Vercel stage predates this dependency fix.
