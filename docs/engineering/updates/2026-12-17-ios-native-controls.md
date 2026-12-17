# iOS guide controls and sheet presentation

Codex · 2026-12-17 · ui/ios-native-controls from 8c077130

Use the guide's compact lower controls as the iOS reference. The panel above UIKit was opaque even after native capture. The earlier high-specificity background won over the active-state rule in every tested light and dark layout. System appearance could also send light styling to the native glass in a resolved dark theme.

* GlassChrome.swift uses UIButton.Configuration for native header, rail and dock actions. The parent supplies the material. Keep the original image, labels, disabled state, badge and tap routing.
* MovoNativePlugin.swift sends a 44–72pt minimum derived from the UIKit headline line height. iosInterface.js validates and removes the ephemeral value on teardown. Long text can increase the height further.
* App.css and AdaptiveLayout.css apply the guide panel radius and softer depth to iOS sheets, feedback and focus to shared controls, capsules to action buttons and common target sizes on iPhone and iPad. A stronger tablet rule previously ignored the supplied target. Only the acknowledged sheet gives up its opaque surface and elevation. Child fields and the opaque fallback retain their colors.
* nativeSheetGlass.js passes the resolved dark theme for system appearance. WebView forms keep their original controls and handlers, including native select pickers. No second interactive layer or duplicate financial submission path. The change does not convert every React form to a UIKit view.

No financial writes, account settings, migration, navigation permissions, or production actions. Revert the feature commit if native acceptance fails. Verify VoiceOver, system theme changes, Reduce Transparency, expanded text, sheet stacking, guide playback, header and dock on iPhone and iPad. The native changes require a new installed build.

## Verification on 8c077130 plus this change

* Node 26.14, npm ci --offline --no-audit --no-fund, exit 0.
* npm test -- --runInBand --runTestsByPath src/lib/{iosInterface,nativeSheetGlass,nativeChrome}.test.js src/components/{MovoGuide,ConfirmDialog,SheetLayers}.test.js. Two new tests failed before implementation (81 passed, exit 1). Both now pass, 83/83 across six suites, exit 0.
* NODE_ENV=development MOVO_UI_QA_ENTRY=briefing node scripts/ui-qa/build.cjs followed by node scripts/ui-qa/briefing.cjs --ios and node scripts/ui-qa/briefing.cjs. Playwright, local Chromium, synthetic data, 320, 390, 768 and 1280 CSS px, light and dark. Eight iOS CSS cases and eight web cases passed (exit 0). The first probe sampled an unfinished CSS transition. After waiting for animations, the baseline still showed a solid surface in all eight cases. The second run exposed a 44px tablet override for a requested 52px control. The final run confirmed transparency only while the active marker is present, restoration, layout and functional controls. Screenshots show the solid fallback. No simulator, signed build or on-device result is inferred.
* [Before and after screenshots](evidence/2026-12-17-ios-controls/). Browser harness in scripts/ui-qa/briefing.cjs. Regression assertions in src/lib/iosInterface.test.js and src/lib/nativeSheetGlass.test.js.
* npm run build exited 0 on the branch based on 8c077130. All 15 prebuild Node checks, TypeScript, 2,434 tests across 336 suites, optimized compilation and packaging of 299 offline resources passed. React act warnings remain. Main gzip JS 548.87 kB and CSS 135.36 kB. The separate seven-PR integration run tested a different tree.

Tracked here and in docs/PR_PROGRESS.md. iOS compilation and App Store acceptance remain unverified.
