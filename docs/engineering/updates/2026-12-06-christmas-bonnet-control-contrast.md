# Improve contrast for the Christmas bonnet switch

Date 2026-12-06 PHT. Contributor Codex. PR #381, previous head `935bbdf`.

An independent review of the exact-head browser artifact found that the Owner Access checkbox caption had 2.82:1 contrast in dark mode. The label now uses the existing owner text color, which gives 14.30:1 against the dark card and 16.21:1 against the light card. The whole label has a 44 CSS pixel minimum height.

`src/owner/OwnerExperience.js` and `src/components/ChristmasBonnet.css` scope the style to the bonnet switch. The browser fixture in `scripts/ui-qa/bonnet.cjs` checks the rendered contrast and target size at 320, 390, 768, and 1280 pixels in both themes. All eight loopback profiles passed. The prior branch's exact-head hosted artifact was inspected as part of the review.

The correction uses local fictional fixtures and leaves authorization, storage, opt-out rules and the default setting unchanged. Revert this commit to restore the earlier switch styling. The new commit needs hosted checks and the applicable preview and device acceptance in the previous release record.
