# Original green MOVO launcher

Codex · [PR #552](https://github.com/nasrinaiv0/movo/pull/552) · 2 January 2027 · Follow-up to `010cc3d`, based on `7daaa4c`.

## Owner direction and implementation

The owner wants the original green wallet with transparent glass and no fireworks. This replaces the neutral finish in the [previous design](2027-01-01-rounded-glass-kit.md). The visual references were the original MOVO color mark and iOS master in this repository. The source artwork and in-app logo remain unchanged.

- The three approved-size PNGs in `scripts/app-icons/glass/` are the packaging inputs. The artwork uses a generated green material reference, the original wallet proportions and the installed glass kit. The folds, button and clasp have their own opacity. Color shows through the clasp where it overlaps the pouch. The standalone [studio](../../../scripts/app-icons/glass-kit/README.md) uses that contour for its photo preview.
- Both iOS launcher names have the same translucent green foreground with native refraction and no fireworks layer, exterior shadow or specular reflection. The default App Store and watch image uses a light opaque backing. Dark artwork and the separated foreground support transparency. The system decides the final icon appearance. PNGs alone cannot refract moving wallpaper.
- The Play image, Android adaptive foreground, legacy launchers and Wear OS use the same transparent artwork. The standard adaptive backdrop is empty. The separate Android splash asset, themed glyph, seasonal badge choices and web marks keep their earlier designs.
- Both existing default identifiers continue to work on upgrade. The picker uses the existing plain brand preview. The app no longer suggests switching between visually identical standard launchers. Badge holders can still switch their seasonal artwork. No customer data, permissions, backend, purchase, credential or migration changes.

## Verification

The old green-channel and contour checks failed against the neutral art. The default launcher also had an extra layer, and a seasonal switch could still be offered. Regression coverage now checks these cases, the original silhouette within one percent, separate green tones, background and clasp transparency, corner falloff, adaptive safe area and all legacy densities.

- Regenerated to a separate directory and compared all 118 outputs byte for byte against the repository and the SHA-256 manifest. Verified the two-entry store ZIP contains the 1024 × 1024 RGB Apple PNG and the 512 × 512 RGBA Play PNG. The transparent foreground is separate.
- Passed 29 Jest tests across the picker, update sheet and icon helpers, 50 Node icon tests, eight branding tests, five Play bundle tests and 49 Apple tests. The three macOS-only cases were skipped locally. Both Java launcher policy suites passed.
- The offline studio passed live refraction, navigation, resize and download checks in Chromium and WebKit. Reviewed the launcher on light, dark and colored backgrounds.

Hosted build results belong on the PR for the exact revision. Check the installed icon on iOS in default, dark, clear and tinted modes and on Android with a launcher mask. Verify updates from both default identifiers. No signed submission or store rollout was performed.

## Rollback

Revert this revision as a unit to restore its parent’s launcher assets, recipe, seasonal suggestion, packaging pins and studio. Both identifiers still exist, so no preference migration is required.
