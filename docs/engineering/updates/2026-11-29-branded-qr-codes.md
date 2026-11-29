# MOVO logos on generated QR codes

**2026-11-29 PHT.** Contributor: Codex. Baseline: `035746439077437f53a34d2dfb8018fdf7960241` on `main`. Isolated branch for the requested QR branding; open PRs #348, #349, #352 and #355 keep their existing scopes.

## Implementation

- `src/components/MovoQrCode.js` uses the existing MOVO wallet geometry and palette with the existing QR encoder. A small center mark and level H error correction reserve room for the logo. The four-module white quiet zone and dark QR foreground preserve legibility.
- `FriendInvitations.js` and `ReferralSheet.js` render the shared SVG. This covers the Friends profile invite plus the iOS and Android download codes with and without a referral code. The logo is embedded in the SVG, so the existing Friends PNG export carries the same mark without an asset request.
- `src/App.css` gives the referral codes more space on short screens and keeps both within their columns. The compact 320 × 568 layout had rendered them at about 67 CSS px, which failed the browser decoding check.
- Invite tokens, validity, referral attribution, sharing and API contracts are unchanged. Imported bank and e-wallet payment QR images retain their source data. There are no dependencies, new network requests, permissions, data or schema changes. The release documentation and privacy policy require no content changes for this visual update.

## Validation before commit

- `CI=true npm run build` on Node 26.13.1 passed type-checking and all 1,885 tests across 283 suites, compiled the optimized bundle and generated its offline app shell.
- Targeted React suites covered Friends creation and revocation, signed-in and signed-out Referrals, the Friends scanner and Wallet uploads. All four suites passed with 23 tests.
- Chromium rendered the actual Friends and Referrals components with fictional data at 320 × 568, 375 × 667, 390 × 844 and 768 × 1024, in light and dark. Browser request interception supplied fixture data; the fixture never contacted production. Decoded the rendered QR pixel data using MOVO's existing `jsqr` package, including signed-in and signed-out download links, two shared PNGs and 120 distinct synthetic Friends URLs across two origin lengths. All 162 decoded to the original payload.

## Review and rollback

- Review the exact PR head in hosted CI and in the Vercel preview. Verify the production-like QR URLs with the iOS and Android cameras at typical scan distance, including a compact handset and an exported Friends PNG shared from iOS.
- Independent Claude review brief: verify the logo footprint and white border, the short-screen layout, spacing, typography, and button alignment in both themes. Check SVG-to-PNG export in WebKit, confirm scan behavior across representative devices and verify that wallet uploads, expired or revoked invites and referral attribution retain their existing behavior. Keep any frontend optimization inside this QR scope.
- Roll back by reverting the isolated change. No migration or remote configuration change is needed.
