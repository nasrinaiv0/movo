# MOVO 2.0 brought up to date with main, 2026-12-22

PR #504 stays a draft. Nothing here is merged to `main`, deployed, or sent to a store. No database migration was applied.

## Main merged into #504

`main` (147a6d5f) includes #508 and #512. 32 files conflicted. `main` is released and owner-approved, so its structure was kept and the MOVO 2.0 additions were put back on it.

| Area | Result |
| --- | --- |
| iPhone tab bar | The system tab bar from #512. The 52pt dock and its clearance value from #504 are gone. The Android tab arrival animation stays. |
| Saving | One save at a time per login (#512), plus the review rules for Shortcut drafts (#504). |
| Chat logging | People still review a draft first. After a write starts, only a changed login can stop it, so leaving the chat or MOVO no longer hides a saved record. |
| Signing out | Home screen cards and Live Activities are cleared, the login is checked again, then the session ends. |
| Text | Translations from both sides, with no duplicate rows. |

### Problems the merge would have caused without a conflict marker

- `api/purchases/profiles.js` checked only that a login token was genuine. It now also requires the login session to be active, like every other signed-in route since #512. A signed-out session can no longer sponsor or join a group of profiles.
- Logging out from a locked profile, and signing out of all accounts, called the sign-out function the old way and would always have failed.
- Two values named `workspaceReady` were merged into one object. The screens now get one value, true only when the login, the saved data and setup are all ready.
- The step that selects the phone automation key for the signed-in account was lost and is restored.

### Tests added

- A signed-out session is refused as sponsor and as member.
- The automation key follows sign-in, account switch and sign-out.
- The workspace is ready again after the same person signs in a second time.

## Rollback

Revert the merge commit on the PR branch. There is no data or schema change.
