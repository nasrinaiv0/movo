# Keep Glass effect opt-in within each MOVO account

Date 2026-12-06 PHT. Contributor Codex. PR #379, previous head `7de5bb8`.

Independent review reproduced the Glass effect carrying over to a guest or another account without a saved setting. `src/lib/ownerPreferences.js` keeps the choice in the scoped record and filters it out of shared device defaults. The existing cloud path still synchronizes the choice for the same account. A shared legacy copy can be read without applying the choice or opening an unrelated recovery prompt.

`src/lib/ownerPreferences.test.js` verifies the opted-in owner, a new account, guests, and a legacy copy. All 81 targeted App, GlassLens, and owner preference tests passed locally. The combined feature rehearsal passed the production build and 2,031 tests. The updated PR still needs hosted checks and the installed iOS and Android WebView acceptance defined in the original engineering update. No schema, permission, or deployment change. Revert this commit to restore the previous device fallback behavior.
