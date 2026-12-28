# Tablet menu and Friends privacy

28 December 2026 · Codex · fix/restore-tablet-menu-20261228 · base 7bf0b47

## Reproduction and changes

- In the 768 × 1024 synthetic guest flow the Financial planning tile was visible but Chromium repeatedly hit the app container. The two-column shell suppressed pointer input, and only main and nav restored it. In `src/DuoLayout.css`, restore taps on the direct list column too. Keep the gaps between panes transparent to input. In `scripts/ui-qa/device-compatibility.cjs`, click the tile without forcing it, check the detail screen and return to the preview at three widths.
- The privacy notice in `FriendMessages.js` promised deletion of messages without explaining that a reported copy can outlive the thread. Align this with [the December 26 retention behavior](2026-12-26-reported-message-copy.md). In `FriendsController.js`, explain the copy and card exclusion before confirmation. Updated 12 core catalogs and the Cebuano supplemental entries. At 320 × 402 the existing height cap hid the end of the notice. Let the popover use the available thread height in `FriendsWorkspace.css`, retaining scrolling for larger text.
- `FriendsSheet.test.js` checks the disclosure, declined confirmation and identifier-only submission. `scripts/ui-qa/friends-workspace.cjs` checks the notice above the composer and captures both disclosure and confirmation. The [data flow comparison](../../store-compliance/PROVIDER_AND_PRIVACY_REVIEW.md) identifies the signed features to check against each store's disclosures.

### Rotation regression

With reduced motion the Arabic transaction dialog at 674 × 370 sometimes started at y = −4. Frame sampling caught the phone sheet at 354 px tall with the previous 20 px bottom gutter. The global short transition duration applied to the implicit transition of all backdrop properties. In `src/AdaptiveLayout.css` limit transitions to opacity and background color. The gutter must immediately become 8 px. The regression test rejects active padding transitions and keeps the original safe-pane checks and timings.

## Security, compatibility and rollback

No change to collection, database, legal agreement, paid products, permissions, moderation roles, rollout switches or signing. Reviewed the selectors against the actual direct aside and verified that cancelling a report sends nothing. The safety copy describes existing behavior even when a report was made on another client. To roll back, revert the UI, catalog, generated dictionaries and associated tests together. Reverting the copy does not reverse backend retention. Keep the reporting switches off until rollout prerequisites are met.

## Local verification

- 3,502 Jest tests in 417 suites passed. This includes the Friends cancellation, billing and trial fixtures. The suite logs existing React act warnings. TypeScript and the localization build passed.
- 63 Node tests passed for release requirements, CI, store checks, iOS readiness and the Apple product lookup using fixtures. The Apple and Google build metadata checks passed. The unsigned web asset build for the stores passed the original asset checks and packaged 165 offline resources.
- Browser fixtures passed eight Friends profiles and 34 AI safety and owner moderation scenarios. The safety fixture used the unchanged AI and owner components on the base revision. The Friends check exercised privacy and confirmation on the edited components. Reviewed the 320 px phone notice and confirmation, an Arabic report form and the 768 px menu with synthetic data.
- Before the sheet fix the reduced-motion padding assertion failed. On the rebuilt package the 674 × 370 dialog had 8 px clearance at both edges in English and Arabic. All 42 layout checks per language passed, including clicks at 768, 1024 and 1440 px, preservation of the draft and the balance after reload. Reviewed the mirrored Arabic split view.

## Remaining release work

Vercel production lists moderator settings, but neither reporting flag appeared in the project inventory. No settings were decrypted or changed. Follow [moderation operations](../../store-compliance/MODERATION_OPERATIONS.md) and the [message rollout order](2026-12-26-reported-message-copy.md). Confirm an independent reviewer for conflicts, test signed clients with synthetic accounts, and obtain separate authorization before activation. Never infer a successful report from a disabled control or a simulated response.

Use new signed artifacts for device and purchase verification. Confirm eligibility, localized renewal terms, cancellation, restore and revocation on both stores. Confirm the Apple Gold Monthly v2 product in App Store Connect. Verify console declarations against actual release traffic, current signed binaries and provider practices. Hosted results belong to their own commit.
