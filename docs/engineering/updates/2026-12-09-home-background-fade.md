# Home background fade

2026-12-09 · Codex

Home's canvas previously showed a flat theme color. The owner requested a color fade from the top. `src/screens/Home.css`, loaded by `src/screens/Home.js`, uses the selected accent and fades to the existing page color over a bounded fraction of the viewport. Dark mode uses a softer tint. The light-mode greeting uses a stronger foreground over the fade. A selected scenery background or illustrated Home header keeps its own treatment.

On base `093767e3`, `CI=true npm run build` exited 0 with Node 26.14.0. Typecheck, all 13 prebuild Node checks, all 2,110 Jest tests in 309 suites, the production build and offline worker generation passed. The Jest run emitted existing React `act` and timer warnings.

Isolated Chromium verified 14 profiles using the production bundle and guest fixtures. The matrix covered 320, 390, 768 and 1440 px widths in light and dark modes, custom accents, Glass disabled, scenery and forced colors. Before and after mobile captures used the same bundle with and without the three new style rules. Header, balance card and utility group geometry matched. The tint reached the base color before Money Flow, Wallet used its normal background, and the strongest tested tint kept at least 4.67:1 greeting contrast. No horizontal overflow or uncaught page errors were observed.

The change requires no database, API, entitlement or preference migration. Revert the PR to restore the flat background. Browser checks used Chromium, and physical-device verification is pending.
