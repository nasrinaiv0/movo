# 2026-12-05 — Owner-controlled Christmas mascot bonnets

Baseline `ed65329d6b73a656552bd8a657b8a07c79b8a5eb`. Owner requested all built-in MOVO mascots wear Christmas bonnets, with Owner Access enable/disable.

## Implementation
- Reuse the existing audited, optimistic-concurrency owner `seasonal_theme` JSON setting. Optional strict boolean `christmasBonnets`; missing is off. No key, schema, policy, migration or permission changes. The toggle is independent of the holiday theme mode, and the existing user holiday opt-out wins. Save and publish is explicit.
- Original locally authored flat SVG ornament, per-sign fitted coordinates, two hats for Gemini and plush Pisces. Existing plush sources, blinking, look-at, spending mood and entitlements retained. Classic Aries bonnet lives inside the animated head group; guardian and zodiac atlas hats inside their figure groups. Recognition uses the same portrait wrapper. No custom user photos changed.
- App-wide context shares the setting across Home, selection, sign-in and recognition; existing app-config cache/refresh behavior retained. Older apps do not render hats; older owner API versions may drop the optional field, safely turning it off. No new dependency or external image request.
- Files: App, ChristmasBonnet components/helpers, Aries art and mascot, plush and guardian components, recognition, owner experience, config validation and regression tests.

## Verification / release hold
Source portraits and guardian atlas inspected from exact baseline. Automated tests authored for boolean validation, owner preview/save, user opt-out, all 36 plush expressions and 13 sign-in figures. Full app checkout blocked by sandbox DNS; actual browser/native preview, full CI, Vercel and independent Claude review are NOT yet verified. Per-expression and small-size visual fit require actual screenshots; do not publish or merge until those gates pass. No production setting changed.
Claude Opus 5.5 review request: inspect exact-head security and owner access, stale config/concurrency, portal coverage, per-expression hat fit, clipping, button spacing, typography, 320/390/768/1280 responsive layouts, accessibility, mobile GPU and reduced motion. Improve only confirmed defects.
Rollback: turn off the owner flag on a supported app; revert the candidate commit if needed. No migration reversal.
