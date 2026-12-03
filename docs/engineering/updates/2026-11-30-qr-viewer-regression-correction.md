# QR viewer regression correction and exact-head audit

Date: 2026-11-30 PHT. Contributor: ChatGPT. Replacement for `829e0132470b83eae3c4a1b4af7c6a266a529e04` with same source and test changes, original parent `d6ef21cf7a3c79b23b6b499562bf1930363ccb1d`. No runtime changes in this correction.

## Finding and repair
Phase 1 CI run 46282825496, job 141408725026, stopped in scripts/require-pr-documentation.cjs because the test-only commit lacked a dated engineering update. This replacement includes both required documentation files in the very same commit. The gate remains unchanged. Earlier commits are preserved; replacement candidate is prepared without moving the draft branch.

## Evidence
The original head's four workflows passed: finance isolation, hybrid sync, Cloud Run, Friends visual acceptance. iOS and Vercel were pending at initial inspection. Full Phase 1 tests did not execute. Artifact 15318184309, SHA-256 743ad45147a919e677efda77d87745c32e1290d87f56225fda3ff821e7fa6d65, ZIP CRC verified, workspace/results.json names exact original head and clean tree. Eight actual Friends QR screenshots (320, 390, 768, 1280 pixels, light/dark) were visually inspected and decoded by OpenCV to the same fictional loopback invitation URL. The screenshots show the normal state, not expanded dialog; no native acceptance inferred.

## Claude independent review brief
Review the exact corrected candidate head after authorized branch update. Preserve QR encoding, logo, white quiet zone, original export selector and bank QR uploads. Audit native dialog focus trap, Back/Escape, backdrop, removal/replacement of invite, account changes, duplicate dialogs, nested sheets, reduced motion and browser support. Verify accessibility names, close control, compact padding, typography, 320px and large-text layouts, short landscape, dark/light, no overflow and no unintended motion. Test actual Friends and both referral QR dialogs with signed-in/out fictional fixtures in Chromium and WebKit and actual iOS and Android native app/emulator, compare decoded original/enlarged/exported payloads, capture actual screenshots. Record exact head, commands, outcomes and artifacts. Do not merge, deploy production, use production data, add dependencies, or alter the documentation gate. Independent review is pending, not claimed.
