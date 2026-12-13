# Seasonal mascot outfits and owner controls

**MOVO-HOL-02 · P1 · TESTED locally · Production unchanged.** Base `6febd31f317e8cf504d2fee2f434811f31258c22`. The requested holiday customization is a scoped exception to the general visual freeze. No authorization, finance, store, RLS, release or sign-in rules have been relaxed.

### Problem and fix

The old renderer accepted one Boolean and always drew the same hat. A long open session could also keep old public settings until the next eligible navigation. The existing independently published Christmas switch remains available. The owner can now also enable a holly bonnet, star crown, lantern cap, heart bow, crescent crown, witch hat and marigold wreath individually. In Owner → Experience → Holiday theme, choose a theme or calendar, pick the matching looks under **Mascot costumes**, check today's preview and use **Save and publish**. Turn off the independent switch too if no accessory is wanted outside selected dates.

- `src/lib/appConfigRules.js:67` validates a short, unique list of built-in IDs and returns a canonical order. The same owner API still checks authentication, owner privileges, MFA and edit version. `src/lib/christmasBonnet.js:30` applies opt-out first, the active date-eligible look second and the original year-round Boolean last. SVG primitives are code-owned. Configuration cannot supply HTML, URLs, executable code, color values or paths.
- `src/owner/OwnerExperience.js`, `src/components/ChristmasBonnet.{js,css}`, `src/lib/ariesArt.js` and `src/App.js` share fitted positions, preview, selection, Discard and published state. The original sample art remains local. The Gallery below shows classic, guardian and plush placements. The separately reviewed Platinum Galaxy branch is outside this build.
- `src/lib/appConfig.js:54` coalesces reads, preserves the last good public settings across offline failures, retries after reconnect, refreshes when visible every 15 minutes and cleans up on unmount. The 650 ms startup deadline is unchanged. No extra financial data is fetched or cached.
- `supabase/migrations/20261204090000_owner_app_studio.sql` already stores these optional values in the seasonal JSON object. No SQL, migration, production publish, native plugin or OTA code delivery. A client must already contain the art renderer. Old builds supporting only the Christmas switch can still use it. New styles require one compatible mobile build, then owners can switch them remotely after a successful sync. Offline devices keep their last copy.

### Verification

Node 26.14.0, dependency tree from the clean lockfile install. Tests began with missing behavior. After implementation, focused Jest passed 65 tests in 10 suites. Regression coverage is in `src/components/ChristmasBonnet.test.js`, `src/lib/{appConfigRefresh,mascotCostume}.test.js`, `src/owner/{OwnerStudio,ownerApi}.test.js`. The existing React test warning output remains.

| Check | Result |
| --- | --- |
| `CI=true GENERATE_SOURCEMAP=false npm run build` | Exit 0. TypeScript, 14 prebuild tests and 2,141 Jest tests in 314 suites passed. 3,525 strings, 12 complete and 85 limited catalogs. Production compile and 283 offline resources. |
| `BABEL_ENV=development MOVO_UI_QA_ENTRY=bonnet node scripts/ui-qa/build.cjs` then `OWNER_QA_CHROME=/usr/bin/chromium node scripts/ui-qa/bonnet.cjs` | Exit 0. Eight light/dark profiles at 320, 390, 768 and 1280. All seven selections, keyboard, contrast, discard, save all, turn off and save, 36 plush views with 42 accessories, 14 guardian/classic placements, locked picker and owner sign-in. Synthetic config only. |
| `node scripts/ui-qa/pwa-lifecycle.cjs` with local Chromium | Exit 0. Both launch layouts, Home and update bonnets, offline wallet, guarded refresh, focus restoration, cross-tab draft and sealed pending sync. |
| ESLint with React App config and ES2021 environment, `git diff --check` | Exit 0. One existing redundant strict-mode warning in CommonJS. |

[All seven](evidence/2026-12-13-costumes/1280-light-lineup.png) · [Oversized first iteration](evidence/2026-12-13-costumes/390-dark-before.png) · [Revised phone](evidence/2026-12-13-costumes/390-dark-costumes.png) · [Narrow light](evidence/2026-12-13-costumes/320-light-costumes.png) · [Tablet](evidence/2026-12-13-costumes/768-dark-costumes.png) · [Gallery](evidence/2026-12-13-costumes/320-dark-gallery.png) · [Sign-in](evidence/2026-12-13-costumes/1280-light-signin.png)

**Remaining.** Require protected CI, review with the owner redesign and Galaxy branch, signed native testing and an authorized owner publish before claiming live changes. To roll back, uncheck the new calendar looks through the owner interface and restore the previous web/native artifact through the usual review process. Older readers ignore the optional field. Preserve the original Christmas switch and user preferences.
