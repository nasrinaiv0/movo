# Two glass actions · 2026-12-17 · PR #478

NAV-19 · P1 · TESTED locally. The initial 138×46px compact action still took more space than necessary. src/components/QuickAddSheet.js now names the actions Log and NasrinAI, keeping the existing localized transaction description and route. A white MOVO wallet with a green Plus badge replaces the receipt. src/App.css separates each 100×34px visual pill from its 44px touch area. The clipped gradient moves in blue, platinum, purple, green and white with offset phases. Only the tint transforms during idle time. Reduced motion holds it still. Longer translations can wrap.

src/App.test.js verifies the wallet asset and glyph. scripts/ui-qa/quick-add.cjs failed on the previous width. Node 26 npm run build passed typecheck, 336 suites, 2,456 tests and produced 299 offline resources. Chromium node scripts/ui-qa/quick-add.cjs exited 0 at 320, 390 and 430px, light and dark. Assertions cover the motion loop, static alternative, hit areas, labels, focus return, navigation and no writes.

[Previous](evidence/2026-12-17-quick-add/compact-390-dark.webp) · [Light](evidence/2026-12-17-quick-add/glass-320-light.webp) · [Dark](evidence/2026-12-17-quick-add/glass-390-dark.webp) · [Large phone](evidence/2026-12-17-quick-add/glass-430-dark.webp)

No schema, authorization, financial or production changes. Revert this commit to recover the prior compact treatment. Hosted checks, independent review and physical devices remain pending.
