# MOVO Christmas community loading screen — 2026-12-06

## Purpose and scope

Owner-approved generated Christmas composition with diverse inward-facing professionals, travelers, parents, students and workers at the bottom. Keep the current logo, owner title/tagline, palette, validated holiday decorations, session timing and user decoration preference. Apply only while the existing custom loading screen is enabled and the Christmas decoration is active. Do not add simulated system chrome, a fake progress indicator, identity tracking, external requests or new owner settings.

## Asset provenance

Source: owner-approved ChatGPT-generated illustration (851 × 1849), SHA-256 `e7ebd1cc6a95efdff1d8236b1a92589504d1b7ac07663eab9c807b2443050748`. Local deterministic preprocessing cropped the lower artwork, replaced central baked brand pixels with the surrounding dark backdrop, feathered edges and encoded WebP. Derived `public/movo-christmas-community.webp`: 851 × 1025, 118,158 bytes, SHA-256 `6eac3cc45faf0d0b006830d55605fc870ce56451430bda21e99b5b581886f14f`, verified Git blob `85a7d553a2acbb26729fd9c3a194035a0110fbdf`. The artwork is a decorative fixed local asset, not owner-supplied markup or a URL. No real user data or third-party photos.

## Implementation

- `public/index.html`: shared season-gated CSS for first-frame, React and owner preview; responsive safe space for the live brand and long text, bottom-contained artwork, brief entrance that respects reduced motion, no touch or accessibility-tree content. Decorative artwork is suppressed on very short/phone-landscape screens to keep branding readable.
- `public/splash.js`: expose the validated current season after existing SVG allowlist processing; no changes to parsing, dates, owner route exclusion, allowlists or storage.
- `src/components/LoadingScreen.js`: same season on the shared React session surface; owner preview already has the matching season attribute.
- `scripts/build-offline-worker.cjs`: pre-cache the existing public splash script and new public WebP; hash both into the shell revision. Preserve private-route, query, origin, and write exclusions.
- Regression tests cover exact asset hash/size, season selection and opt-out, owner preview selection, React status/branding and offline precache revision.

## Evidence before commit

Exact main baseline `ab1e3ba5fe11c0ab26c3925b75454e2061643f22`. Python verified source and derived image dimensions, size and SHA-256; the GitHub binary transfer returned the exact expected Git blob. Isolated Chromium layout fixture using the candidate CSS, actual derived WebP and equivalent canonical SVG paths: initial 320px enlarged-copy overlap reproduced, corrected with reserved vertical space, 16/16 phone/tablet/desktop light/dark profiles passed horizontal overflow, 130% text, no artwork-text overlap, reduced motion and non-Christmas state; four owner-preview fixture widths (184–240px preview) passed long-copy separation after adjustment. This is a component/layout fixture, not a built MOVO or native screenshot. The container could not reach GitHub DNS or a localhost HTTP page; tests used in-memory HTML and data URL only to render the fixture. Full Jest, strict build, hosted CI, offline runtime, actual MOVO browser and iOS/Android screenshots and independent reviewer acceptance remain required.

## Security and rollback

No authentication, billing, API, migration, entitlement, native signing, startup delay or production configuration change. Asset is publicly bundled and contains only generated artwork. No paid resource creation or publication. Revert the atomic commit to restore prior presentation and precache list. Keep draft until exact-head CI and independent Claude Opus 5.5 review (if independently available) pass; review spacing, mobile/tablet/desktop, theme contrast, safe areas, motion and offline startup.
