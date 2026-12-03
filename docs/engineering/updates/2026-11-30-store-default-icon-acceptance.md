# 2026-11-30 — Store artwork default acceptance and capability test correction

Parent 6a5c3c2d4788b059cef926cb340dea2ae5e6e68e, PR #359. Owner requires the exact store listing artwork as the fresh-install and reset default. The repository contains public/icon-512.png and the iOS 1024px AppIcon asset, plus separate Android generated legacy/adaptive artwork. The exact uploaded store artwork is not identified or authenticated; public listing lookup failed. Do not substitute a festive concept, another publisher's icon, or a guessed asset.

## Required acceptance (blocking)
- Obtain original owner-approved listing source PNG (Google Play 512px, ideally original 1024px or vector master for iOS); record SHA-256 and verify current listing visually. If stores differ, owner must designate master.
- Generate platform-specific assets from that master: Android five density pairs and adaptive foreground/background with safe-zone and themed monochrome, iOS opaque 1024px primary asset, web 192/512 and Apple touch icon. Update default preview to match. Respect OS masks and theme overrides. Preserve alternate badges, entitlements, owner-scoped choices, aliases and deep links.
- Fresh install before opening, offline first launch, reset default, upgrade preserving a selected alternate, restart and actual launcher screenshots on approved Android/iPhone/iPad. Compare to original, require exact-head CI and independent review. No store upload or production release.
- Do not dynamically fetch store imagery on launch; package verified assets at build time. No uninstallation instructions for existing users.

## Before-commit CI correction
Phase 1 run 46294603534: 283/284 suites, 1886/1887 tests passed; nativeAppIcon serialization test expected bridge invocation after a single microtask, before the new capability query completed. Replace timing assumption with explicit bridge-entry signal, mock capability response and cover unsupported/legacy/invalid state. Runtime unchanged; no acceptance assertion removed. Local full locked Jest environment unavailable; fresh CI required. Android and disposable AAB failed at web suite; Vercel failed; iOS/R8 still running at inspection. No claim of new-head success. Store image implementation is blocked on source asset, not complete. Keep draft.
