# 2026-12-14 — Shortcut-logged transactions can be edited and deleted again

Owner report: a transaction logged by the Shortcut automation could not be edited or deleted ("i can't edit or delete in transactions").

## Root cause

Edits and deletes go through `writeHybridFinance` → `commitLocalFinanceChange`. That function fences each change with the IndexedDB record projection: the stored row's `updated_at` must equal the revision the edit was checked against (`Concurrent edit: local record revision changed.`).

Only three things wrote that projection:

- this device's own journal entries;
- the acknowledgement of a direct cloud write;
- the one-time legacy migration.

Some rows reach the account by other routes:

- a Shortcut log saved on the device while MOVO opened offline or in device-copy mode, then uploaded by reconciliation;
- a row written by the server;
- a row changed on another device.

Such a row kept a missing or stale revision in the projection. Every later edit or delete was refused on the device, before any request reached the cloud. Read-only production logs agree: no failed edit or delete requests reached the database.

## Fix

`lib/hybridLocalStore.js` `acknowledgeReconciledWorkspace` runs after every complete, owner-checked cloud read in `refreshCloud`. In the same IndexedDB transaction that retires confirmed intents, it now also rebases the record projection on that read.

The projection is **not** changed for:

- a record that still has a pending, in-flight or conflicting intent, so the fence keeps protecting unsynced changes;
- a stored revision newer than the read (a direct save acknowledged meanwhile);
- a row that fails the owner/shape check. A row with another `user_id` is never stored, and one odd row cannot undo the whole acknowledgement.

The fence in `commitLocalFinanceChange` is unchanged. People who are affected now recover after their next successful sync; no data is lost or rewritten.

## Validation

`src/lib/hybridProjectionRebase.test.js` runs the real hybrid store (fake IndexedDB) with an emulated `apply_movo_sync_operation`. It covers:

- a device-saved Shortcut row that syncs, is then edited, then deleted (failed before the fix);
- a server-written Shortcut row, edited then deleted (failed before the fix);
- a record with an unsynced device change: it keeps its projection and stays fenced;
- a foreign-owner row: it never enters the projection.

The hybrid, offline and repository suites pass (166 tests), as do the full suite (2,258 tests) and the typecheck.
