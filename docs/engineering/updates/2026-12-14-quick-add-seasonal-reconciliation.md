# Reconcile Quick Add and native glass with seasonal scenery

- Purpose: reconcile #434 head `3182e1a3267f7b7074ef2321e54db887e93d0a0f` with main `1c1850b4a97712ea0593cb3e0375b2713f3e301e`.
- Preserve original Quick Add, native dock and sheet glass, active glyphs, seasonal scenery and original regression tests. The App.js and App.test.js hunks reproduce the prior PR source exactly on its merge base and apply uniquely to main. CSS is append-only on both branches; preserve both blocks.
- Each of eleven generated locale dictionaries contains 3,544 keys. Readback verified every Git blob and reproduced source cache versions `c92bf5b6e5d1` and `5d305106a03e`; combined version `963e8315bb00`.
- Preserve complete progress histories and unchanged Git blobs. No new runtime test, physical device acceptance or preview build claimed; fresh hosted exact-head CI is required.
- Security/data: no schema or production changes. Roll back through normal Git history; no production promotion.
