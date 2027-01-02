# The rounded glass wallet and offline icon studio

1 January 2027 · Codex · [PR #552](https://github.com/nasrinaiv0/movo/pull/552) · [Original launcher implementation](2026-12-31-clear-glass-launcher.md)

## Artwork

The owner’s second close-up showed an uninterrupted semicircular end. The earlier clasp stayed flat near its corners. A pixel test in `scripts/app-icons/test_branding_generator.py` reproduced the difference before the artwork changed. The revised clasp rounds off across its full height. The corners darken gradually inside the silhouette. The right edge of the pouch stays visible through the strap. No stroke, green dye or surrounding shadow is baked into the wallet.

The three sources in `scripts/app-icons/glass/` produce the default and plain launchers for iOS, Android and Wear OS and the two store images. Updated the matching hashes in `scripts/app-icons/launcher-icons.json`. The separate fireworks layer and seasonal behavior stay intact. There are no changes to the in-app logo, splash, web icons or alternate wallet designs in this revision.

## Photo preview

The owner’s lock-screen example showed detail softening inside the glass while staying sharp outside it. A transparent PNG can blend with a color underneath it. Refraction needs access to the underlying image at render time.

The [offline kit](../../../scripts/app-icons/glass-kit/README.md) adapts the supplied React example with the installed `@moerat/liquid-glass` package. The wallet body, fold, strap and fastener have separate curves. The preview blurs the photograph inside the artwork and bends it near each edge. The switch compares that rendering with the original PNG. The PNG downloads always preserve the approved export bytes.

The studio is a standalone design tool. No application entry imports it. The dune image is a generated sample. Local photos stay in the browser. The tool releases each object URL when replaced or unmounted. There are no new dependencies, runtime permissions, user data flows, release credentials or production configuration changes.

## Verification and follow-up

- Inspected the clasp on several backgrounds and verified all four neutral PNGs, including the 8192 px transparent master. The Apple default has an opaque graphite background. The separate Apple layer and Play artwork carry alpha. All 119 generated files matched both their pinned hashes and the working tree.
- Checked the studio in Chromium and WebKit from 320 to 1440 CSS pixels, including a resize back to phone width, local photo selection, keyboard navigation, reduced motion, the clasp detail and all downloads. The live preview reduced fine detail inside the wallet while keeping the exterior pixels unchanged. Browser tests blocked external requests.
- Local checks passed for 144 Node tests, six icon and branding tests, five Play bundle tests, 49 Apple release tests, both Java launcher suites, iOS source readiness and both stores’ build metadata. Three Apple tests require macOS. The catalog check covered ten opaque and ten dark images.
- All ten workflows passed on [4500e0c](https://github.com/nasrinaiv0/movo/commit/4500e0c8f815800ce39762d22b1221a56a06b0ad), including [iOS](https://github.com/nasrinaiv0/movo/actions/runs/53030269562) and the [Android test bundle](https://github.com/nasrinaiv0/movo/actions/runs/53030269552). Follow the PR for the new revision’s results. Check both launcher options on iOS and Android before a store release. System masks and native clear or tinted appearances can differ from the studio.

Revert the revised artwork, generated launchers, pins, test and kit together to restore the previous revision. No data migration is needed.
