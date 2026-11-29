# Tap-to-enlarge MOVO-generated QR codes

Date: 2026-11-30 PHT. Contributor: ChatGPT. Owner requested tap-to-enlarge on top of PR #357. Parent: `59da831287f8993c44453d89dbfa0d757675707b`. Keep PR #357 draft; no merge, release or production changes. Open PRs #348, #349, #352 and #355 checked for scope.

## Implementation
- Shared QR renderer opens a native top-layer dialog with the exact same branded SVG and payload. No QR re-encoding at a different size, new API, dependency, permission, or financial data.
- Friends invite and referral download QRs use the shared viewer. Friends export keeps the original SVG selector. Existing bank/e-wallet upload behavior and account details lightbox remain unchanged.
- White scan surface, responsive up-to-360px code, 44px close button, backdrop and Escape dismissal, app Back integration, focus restoration, reduced-motion support. Close a displayed QR if its value is replaced or revoked.
- Native dialog and its local key handling avoid the underlying sheet receiving Escape or Tab.

## Validation before commit
- Isolated Chromium fixture using the same viewer CSS and DOM controller, synthetic QR rendered with original MOVO mark: tap, close, backdrop, Escape, Tab isolation, focus restoration and simulated device Back passed. Bounds passed at 390×844, 320×568, 844×390 and 768×1024. OpenCV decoded the enlarged sample to its unchanged fictional payload.
- Fixture is not an installed-app or full React build. Repository access via GitHub connector succeeded but the local sandbox cannot resolve github.com or fetch locked npm packages. Added React regression coverage for payload equivalence, Back, Escape and replacement; execution is pending hosted CI.
- Prior branding head reported 1,885 tests and 162 QR scans; do not carry these results forward as fresh validation.

## Acceptance and review
Exact-head full build, React tests, hosted CI and Vercel, actual light/dark Friends and Referrals screenshots, WebKit and Android native Back/scan acceptance, independent Claude review. Review compact sizing, focus, typography, layout, reduced motion, no stale QR after owner changes, and export. Do not release before gates pass. No privacy/legal changes expected from local visual interaction.
