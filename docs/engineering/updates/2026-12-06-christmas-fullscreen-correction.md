# Full-screen Christmas loading screen — correction, 2026-12-06

Owner correction: use the entire approved Christmas composition as the loading image, with only the canonical wallet rendered as live SVG. Replace the earlier cropped art; preserve all original holiday opt-out, date range, owner loading screen enable, same-origin and offline cache policies. Light and dark share the fixed Christmas appearance; other themes and owner custom text and colours remain unchanged. Phone portrait fills the viewport; wider screens preserve the portrait composition centered on a dark gradient rather than distorting faces or cropping them. Fixed image lettering and decorative dots are not dynamic progress; screen readers get the real loading status. Fallback text is retained below the logo if the artwork fails to load. Owner editor explains the seasonal override.

## Exact source and evidence before commit

Original correction ZIP SHA-256 d44ceee75a96789cdbe6c012c9a4ffbdee78222b622d73fcf5182e76bb0b5986, verified CRC and both SHA256SUMS entries. Exact standard and tall WebP files (144368 and 146404 bytes) are the original package bytes. Git objects 1f2616501f5aa7ce16c699b7f93106398d336a39 and e0a02da9be2191674d8b6550feb43c5996ad0e40 were uploaded and verified against independent local Git blob calculations. No art reconstruction. Package full.css incorporated unchanged except indentation, with supplemental fallback placement. Re-executed the supplied Python Chromium fixture: 18/18 viewport/theme profiles, 9 identical light/dark image pairs, four owner preview profiles. Inspected the 390×844 fixture render. These are isolated fixtures, not actual built MOVO/native acceptance.

## Build failure and rights

Prior head 52a685cd4f691f20da3e66d78ccf1e28e0de1323: Phase 1, financial isolation and three visual workflows passed; Cloud Run and iOS failed because the original-only App Store check rejected unlisted movo-christmas-community.webp. Replace that file, update startup cache and regression fixtures, and permit only both new root-level paths with pinned SHA-256 validation. Missing or altered artwork fails closed; unrelated media still rejected. No change to submission evidence status or Apple approval. See docs/app-store/evidence/christmas-splash-artwork-2026-12-06.md.

## Remaining acceptance and rollback

Full new-head CI, original-only production build, actual MOVO browser/native screenshots, no-image fallback, offline runtime, Vercel exact-head preview and independent Claude review remain required. No credentials, signing, migrations, billing, security policy relaxation, production deployment, merge or publication. Revert this atomic change to restore the previous draft state; do not release the old draft. No paid resources created.
