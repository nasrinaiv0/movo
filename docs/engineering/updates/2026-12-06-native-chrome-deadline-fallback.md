# Restore web Back when the iOS bridge stops responding

Date 2026-12-06 PHT. Contributor Codex. PR #378, previous head `f957876`.

The independent integration review reproduced a stalled native update after Wallet had installed the native bars. Appearance opened with its web Back control hidden while the old native bar stayed in view. The serialization deadline freed the update queue without restoring the web controls.

`src/lib/nativeChrome.js` now clears the native CSS state and remembered tap targets on deadline. It invalidates late bridge acknowledgments and asks UIKit to hide its old bars. A successful later sync can restore native navigation. `src/lib/nativeChrome.test.js` covers timeout after activation and a late acknowledgment.

All 21 focused tests passed locally. The combined feature rehearsal also passed the production build and 2,031 tests. The new PR commit still needs hosted checks and physical iPhone Settings → Appearance → Back validation. No schema, permission, signing, or production settings change. Revert this commit to restore the previous timeout behavior.
