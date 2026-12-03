# Recognition — MOVO launch contributors

Date: 2026-11-30 PHT. Contributor: ChatGPT. Baseline: main `6439ee1c8415cd1858c84c79b3be554a4d882b55`. Owner requested the Recognition section and provided the exact 11 names. Separate draft PR; existing #348, #349, #352 and #355 are not modified.

## Implementation
Settings > Recognition > Launch Contributors opens the canonical Sheet. Four existing happy plush portraits (Aries, Taurus, Leo, Pisces) surround the original wallet mark, with a calm one-shot entrance, solid light/dark surfaces and equal, unranked name rows. Names remain verbatim and in supplied order. The list is scrollable, searchable via Settings and available to guests and all plans. Artwork is decorative, not an entitlement grant; existing mascot selection and finance behavior unchanged. No new dependencies, network endpoints, tracking, storage, permission or migrations. Interface copy has the 11 full catalogue translations; contributor names are not translated.

## Evidence and acceptance before commit
Source inspection confirmed canonical Settings, Sheet, original local mascot assets and catalogue structure. Exact source/name assertions and browser acceptance workflow added. Local checkout unavailable because github.com DNS resolution fails in isolated container; no local full build or actual screenshots claimed. Hosted CI must verify translations, regression tests, responsive light/dark screenshots and navigation; native and Vercel checks and independent review remain pending.

## Privacy and release
The owner requested public acknowledgements. Verify each contributor has agreed to the public display of their name (including the public repository/preview), and that any age-related consent requirements are satisfied, before public release; no contact details or roles inferred. Do not claim global legal clearance. No production rollout or legal document version change is authorized; evaluate publication/privacy notice with owner before merge. Names may be removed on request; because names are bundled, historical versions and Git history may retain them. Verify permission to publish before release.

## Independent Claude review
Inspect exact-head actual captures at 320/390/768/1280, both themes, larger text, RTL and reduced motion; check padding, type hierarchy, title/close overlap, scrolling, tap targets and native Back, no extra data or mascot entitlement changes. Preserve the supplied names and order; no rankings, unsupported titles or rewards. Roll back by reverting the isolated change. Do not merge or modify production without explicit approval.

## 2026-11-30 localization correction
Phase 1 run 46291162499, job 141434858030: documentation, native contract checks, production audit and typecheck passed, but i18n coverage treated all 11 personal names as interface strings because the roster was declared in a component JS array. The existing extractor only scans JS; move the owner-provided names verbatim to a dedicated JSON data file. Keep the catalogue, extractor and all gates unchanged. Six explicit banner/initials foreground-background pairs checked locally against 4.5:1; minimum 5.99:1. Exact-head runtime/browser results remain pending. No name, order, visual design or entitlement change.
