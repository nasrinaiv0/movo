# Make store disclosures readable at 200% text

30 December 2026 · Codex · [fix/mobile-store-disclosures-20261230](https://github.com/nasrinaiv0/movo/tree/fix/mobile-store-disclosures-20261230) · base [3267822](https://github.com/nasrinaiv0/movo/commit/3267822fd0190c96b3b332bb4acbcaefc69e8de8)

## Reproduction

The four live support and legal documents matched their packaged bytes. In WebKit at 390 CSS pixels the deletion card extended five pixels past both edges. At doubled text and 320 pixels, instructions extended to x=402. The content-box width added the card padding and border to the available width. Long email addresses increased the minimum content width. The privacy and terms pages also had horizontal overflow at large text sizes.

## Changes and validation

Use border-box sizing, flexible padding, a shrinkable grid item and wrapping in public/account-deletion.html. Preserve the maximum 678 px outer width. Let long strings wrap in public/privacy.html and public/terms.html. Verified all bytes outside the style blocks against the base. No policy, consent version, URL, account, API, signing or data changes.

Run the local Playwright check in scripts/ui-qa/store-pages.cjs as described in scripts/ui-qa/README.md. It tests support, deletion, terms and privacy in WebKit and Chromium at widths 320, 390, 430 and 768 and at 100% and 200% text. Before the fix, 12 deletion, four privacy and two terms cases failed. All 64 passed afterward. Inspected 16 narrow screenshots and checked the support disclosure, deletion action target and email link without sending a request. Legal page synchronization, 32 app tests, 31 release tests and the whitespace check passed.

## Delivery and recovery

Verify fresh CI and the live public pages on the merged revision. The same files ship in both apps. Check them in the signed packages and test physical devices before public release. No store decision is inferred from the browser tests. Revert this change to restore the former spacing and wrapping if a regression appears.
