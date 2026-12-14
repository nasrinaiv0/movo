# Reconcile Apple Wallet alerts with seasonal scenery

- Purpose: reconcile #441 head `866444ceab3fdca5ce187167f83f198a51538c21` with main `1c1850b4a97712ea0593cb3e0375b2713f3e301e`.
- Preserve every unchanged Git blob; combine the two Wallet keys with all eight seasonal keys in each of the eleven locale dictionaries, preserving original values and order. Each generated dictionary contains 3,545 keys. Reproduced input cache versions `c92bf5b6e5d1` and `634907dc992f` before deriving combined version `aaaa0b474cec`. All eleven new locale blobs were read back and independently SHA-1 verified.
- Preserve both complete progress histories. Keep existing native glass, automation API, parser, tests, and seasonal scenery intact.
- Validation: source dictionary key/value/order checks and both input SHA-1 version checks pass; no new runtime or device test claimed. Fresh hosted exact-head checks and physical iPhone acceptance are required.
- Data/security: no new behavior beyond the existing PR; no production migration or deployment.
- Rollback: revert this reconciliation through normal Git history; do not overwrite main.
