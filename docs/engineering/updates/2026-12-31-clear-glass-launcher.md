# MOVO’s frosted wallet launcher

31 December 2026 · Codex · [Branch](https://github.com/nasrinaiv0/movo/tree/ui/clear-glass-launcher-20261231) from [7daaa4c](https://github.com/nasrinaiv0/movo/commit/7daaa4cc73e84ef524352ca80d2f6311a65080c1)

## Artwork and scope

The owner’s close-up showed a solid-looking clasp. The new clasp lets the right edge of the pouch show through. The wallet has neutral translucent panes, soft internal shading and no surrounding shadow, drawn border or fixed green tint. The 78% width uses the sides of the wallet and excludes the projecting clasp.

The design uses the owner’s wallet references, image generation and the project's `@moerat/liquid-glass` material for the artwork study. The transparent master was rendered at 8192 × 8192. Only the three platform exports in `scripts/app-icons/glass/` are needed to reproduce the launchers. The separate download contains four PNGs including the master. It contains no project files or source code.

- `Wallet.png` is the transparent 1024 px Apple layer. `AppStore.png` is the opaque 1024 px graphite rendering for Apple’s default raster icon. `GooglePlay.png` is the 512 px RGBA listing image. The transparent PNGs admit background color. A static PNG cannot blur a changing wallpaper.
- `ios/App/App/AppIcon.icon` and `AppIcon-Plain.icon` use [Icon Composer](https://developer.apple.com/documentation/xcode/creating-your-app-icon-using-icon-composer) in the App target. The wallet uses native refraction without specular highlights or an outer shadow. The standard icon adds a separate fireworks layer. The catalog retains the existing icon names, opaque defaults and transparent dark appearances. The Apple Watch packaging script still uses the RGB default.
- Android uses the glass wallet in the adaptive foreground, legacy and round launcher images and Wear OS launcher. Existing aliases, the themed monochrome vector and the plain option stay available. Splash XML and the launch theme now reference the previous green foreground as `movo_splash_mark` to preserve its exact appearance.
- `scripts/app-icons/launcher-icons.py` packages native and store assets separately from the web icons. Review a temporary export with `--out` before using `--pin`. The optional `generate-branding.py` overlay also writes the approved seasonal image to the primary Icon Composer package so the default wallet cannot obscure it. No seasonal overlay was activated.

## Checks

Before the change, tests reproduced the shared Android splash resource, shared web and Play image, absence of native glass layers and opaque colored wallet. The previous `opaque.py` check also rejected the existing transparent dark icons. It now validates each appearance separately.

Compared the wallet over green, violet and graphite and inspected the clasp at full resolution. All four ZIP images have neutral RGB channels. The three platform exports match the checked-in sources byte for byte. Regeneration matched all 119 pinned outputs. No web files, in-app components, badge artwork or iOS splash assets changed.

Local checks passed with 144 Node tests, five artwork and branding tests, five Play bundle tests, 49 Apple release tests, both host Java launcher suites including 28 selection cases, the Xcode project parser, iOS readiness and both stores' build metadata checks. Three Apple tests require macOS. The artwork tests cover the visible pouch edge, opacity, centering, the Android safe circle, fireworks and the seasonal override.

## Release and rollback

There are no changes to user data, storage, authentication, entitlements, signing, network requests or dependencies. GitHub checks for the pushed commit are tracked on the PR. Verify the default and plain launchers on a device in light, dark, clear and tinted appearances where supported. Confirm the Android mask, the original splash and the final Apple asset rendering before store delivery. The launcher controls the backing and any live optical effects.

Revert the project references, resource files, generator, checks and pins together to restore the previous icons. No data migration or environment change is needed.
